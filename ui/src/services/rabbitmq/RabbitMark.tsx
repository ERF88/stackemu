import type { SVGProps } from "react";

/** StackEmu's own mark for RabbitMQ: stacked message bars feeding an arrow. Not the RabbitMQ logo or any imitation of it. */
export function RabbitMark(props: SVGProps<SVGSVGElement>) {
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
      <path d="M3 7h7M3 12h7M3 17h7" />
      <path d="M10 7l4 5-4 5" />
      <path d="M14 12h7M18 8l3 4-3 4" />
    </svg>
  );
}
