import type { SVGProps } from "react";

/** StackEmu's own mark for WireMock: a request arrow meeting a stub's answer. Not the WireMock logo or any imitation of it. */
export function WireMockMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M7 10h7M11 7l3 3-3 3" />
      <path d="M17 16h-7M13 13l-3 3 3 3" />
    </svg>
  );
}
