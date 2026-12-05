import { type NextRequest } from "next/server";

import { requireStudioSession, studioJson } from "@/app/lib/studio/api-helpers";
import {
  readRepoTextFile,
  triggerProductionDeploy,
  writeRepoFile,
} from "@/app/lib/studio/github";
import { validateProjectsPayload } from "@/app/lib/studio/validation";

const PROJECTS_PATH = "content/projects.json";

export async function GET(request: NextRequest) {
  const auth = requireStudioSession(request);
  if (!auth.ok) return auth.response;

  try {
    const file = await readRepoTextFile(
      auth.session.accessToken,
      PROJECTS_PATH,
      PROJECTS_PATH,
    );
    if (!file) {
      return studioJson({ projects: [], sha: "" });
    }
    const projects = JSON.parse(file.content);
    return studioJson({ projects, sha: file.sha });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to read projects",
      },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  const auth = requireStudioSession(request, { requireCsrf: true });
  if (!auth.ok) return auth.response;

  let rawBody: { projects?: unknown; sha?: string; publish?: boolean };
  try {
    rawBody = (await request.json()) as {
      projects?: unknown;
      sha?: string;
      publish?: boolean;
    };
  } catch {
    return studioJson({ error: "Invalid JSON body" }, { status: 400 });
  }

  const validated = validateProjectsPayload(rawBody.projects);
  if (!validated.ok) {
    return studioJson({ error: validated.error }, { status: 400 });
  }

  const serialized = `${JSON.stringify(validated.data, null, 2)}\n`;

  try {
    const writeResult = await writeRepoFile(auth.session.accessToken, {
      repoPath: PROJECTS_PATH,
      allowedPrefix: PROJECTS_PATH,
      contentBuffer: Buffer.from(serialized, "utf8"),
      message: "content(projects): update projects.json",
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
      projects: validated.data,
      sha: writeResult.sha,
      commitUrl: writeResult.commitUrl,
      deployed,
      actionsUrl,
    });
  } catch (error) {
    return studioJson(
      {
        error:
          error instanceof Error ? error.message : "Failed to save projects",
      },
      { status: 500 },
    );
  }
}
