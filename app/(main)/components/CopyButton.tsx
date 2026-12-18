"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

import { useLocale } from "@/app/lib/i18n/LocaleContext";
import { getDictionary } from "@/app/lib/i18n/dictionary";

type CopyButtonProps = { text: string; className?: string };

export function CopyButton({ text, className }: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false);
  const locale = useLocale();
  const copyLabel = getDictionary(locale).articles.copyToClipboard;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 700);
    } catch (err) {
      console.error("Failed to copy text:", err);
    }
  }

  return (
    <button
      type="button"
      className={className}
      onClick={handleCopy}
      aria-label={copyLabel}
    >
      {isCopied ? <Check /> : <Copy />}
    </button>
  );
}
