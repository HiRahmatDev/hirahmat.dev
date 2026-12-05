import { type NextRequest } from "next/server";

import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";
import {
  readRepoTextFile,
  triggerProductionDeploy,
  writeRepoFile,
} from "@/app/lib/studio/github";
import { validateResumePayload } from "@/app/lib/studio/validation";

const RESUME_PATH = "content/resume.json";

export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  try {
    const file = await readRepoTextFile(
      auth.session.accessToken,
      RESUME_PATH,
      RESUME_PATH,
    );
    if (!file) {
      return studioJson({ error: "Resume file not found" }, { status: 404 });
    }
    const resume = JSON.parse(file.content);
    return studioJson({ resume, sha: file.sha });
  } catch (error) {
    return studioJson(
      {
        error: error instanceof Error ? error.message : "Failed to read resume",
      },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  let rawBody: { resume?: unknown; sha?: string; publish?: boolean };
  try {
    rawBody = (await request.json()) as {
      resume?: unknown;
      sha?: string;
      publish?: boolean;
    };
  } catch {
    return studioJson({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validated = validateResumePayload(rawBody.resume);
  if (!validated.ok) {
    return studioJson({ error: validated.error }, { status: 400 });
  }

  const serialized = `${JSON.stringify(validated.data, null, 2)}\n`;

  try {
    const writeResult = await writeRepoFile(auth.session.accessToken, {
      repoPath: RESUME_PATH,
      allowedPrefix: RESUME_PATH,
      contentBuffer: Buffer.from(serialized, "utf8"),
      message: "content(resume): update resume.json",
      sha: typeof rawBody.sha === "string" ? rawBody.sha : undefined,
    });

    let actionsUrl = "";
    let deployed = false;
    if (rawBody.publish === true) {
      const deployResult = await triggerProductionDeploy(
        auth.session.accessToken,
      );
      actionsUrl = deployResult.actionsUrl;
      deployed = deployResult.dispatched;
    }

    return studioJson({
      resume: validated.data,
      sha: writeResult.sha,
      commitUrl: writeResult.commitUrl,
      deployed,
      actionsUrl,
    });
  } catch (error) {
    return studioJson(
      {
        error: error instanceof Error ? error.message : "Failed to save resume",
      },
      { status: 500 },
    );
  }
}
