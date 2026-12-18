import dayjs from "dayjs";
import "dayjs/locale/id.js";
import relativeTime from "dayjs/plugin/relativeTime.js";
import localizedFormat from "dayjs/plugin/localizedFormat.js";

import type { Locale } from "@/app/lib/i18n/config";

// Extend dayjs with plugins
dayjs.extend(relativeTime);
dayjs.extend(localizedFormat);

export const formatDate = (
  date?: string | Date | null,
  locale: Locale = "en",
) => {
  if (!date) return "";
  return dayjs(date).locale(locale).format("DD MMM YYYY");
};

export default dayjs;
