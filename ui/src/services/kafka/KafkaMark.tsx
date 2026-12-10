import type { SVGProps } from "react";

/** StackEmu's own mark for Kafka: two nodes on a stream between two rails. Not the Apache Kafka logo or any imitation of it. */
export function KafkaMark(props: SVGProps<SVGSVGElement>) {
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
      <path d="M3 12h4M11 12h2M17 12h4" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="15" cy="12" r="2" />
      <path d="M5 6h14M5 18h14" />
    </svg>
  );
}
