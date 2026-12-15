import { useEffect } from "react";
import { toProblem } from "@/services/api";

/** A mutation's failure; it clears itself when the dialog showing it closes, so an error never outlives its dialog. */
export function MutationError({
  mutation,
}: {
  mutation: { isError: boolean; error: unknown; reset: () => void };
}) {
  const { reset } = mutation;
  useEffect(() => reset, [reset]);
  return (
    mutation.isError && (
      <p role="alert" className="mt-2 text-danger text-sm">
        {toProblem(mutation.error)}
      </p>
    )
  );
}
