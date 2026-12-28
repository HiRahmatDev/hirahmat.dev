"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { twMerge } from "tailwind-merge";

import "./horizontal-carousel.css";

type CarouselScrollButtonsProps = {
  canScrollLeft: boolean;
  canScrollRight: boolean;
  onScrollLeft: () => void;
  onScrollRight: () => void;
  leftAriaLabel: string;
  rightAriaLabel: string;
  topClassName: string;
};

export function CarouselScrollButtons({
  canScrollLeft,
  canScrollRight,
  onScrollLeft,
  onScrollRight,
  leftAriaLabel,
  rightAriaLabel,
  topClassName,
}: CarouselScrollButtonsProps) {
  return (
    <>
      <RoundScrollButton
        direction="left"
        groupClassName={twMerge(
          "left-0 -translate-x-1/2 hidden sm:block",
          topClassName,
        )}
        onClick={onScrollLeft}
        ariaLabel={leftAriaLabel}
        visible={canScrollLeft}
      >
        <ChevronLeft aria-hidden="true" />
      </RoundScrollButton>
      <RoundScrollButton
        direction="right"
        groupClassName={twMerge(
          "right-0 translate-x-1/2 hidden sm:block",
          topClassName,
        )}
        onClick={onScrollRight}
        ariaLabel={rightAriaLabel}
        visible={canScrollRight}
      >
        <ChevronRight aria-hidden="true" />
      </RoundScrollButton>
    </>
  );
}

function RoundScrollButton({
  children,
  className,
  groupClassName,
  onClick,
  ariaLabel,
  visible,
  direction,
}: {
  children?: ReactNode;
  className?: string;
  groupClassName?: string;
  onClick?: () => void;
  ariaLabel?: string;
  visible: boolean;
  direction: "left" | "right";
}) {
  return (
    <div
      data-carousel-arrow={direction}
      data-visible={visible ? "true" : "false"}
      className={twMerge(
        "scroll-button group absolute z-20 rounded-full transition-opacity duration-150 ease-out motion-reduce:transition-none",
        visible ? "opacity-100" : "opacity-0 pointer-events-none",
        groupClassName,
      )}
    >
      <button
        type="button"
        aria-label={ariaLabel}
        aria-hidden={!visible || undefined}
        tabIndex={visible ? 0 : -1}
        onClick={onClick}
        className={twMerge(
          "size-12 bg-white rounded-full shadow-lg flex items-center justify-center text-gray-800 cursor-pointer group-animate-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
          className,
        )}
      >
        {children}
      </button>
    </div>
  );
}
