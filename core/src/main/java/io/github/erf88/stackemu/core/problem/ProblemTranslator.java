package io.github.erf88.stackemu.core.problem;

import java.util.Optional;

/** Lets a module report its own exceptions as problem+json; modules contribute CDI beans. */
public interface ProblemTranslator {
  Optional<StackEmuProblem> translate(Throwable error);
}
