package io.github.erf88.stackemu.core.problem;

/** A failure the API reports as problem+json with {@code type urn:stackemu:problem:<kind>}. */
public final class StackEmuProblem extends RuntimeException {
  private final String kind;
  private final int status;

  public StackEmuProblem(String kind, int status, String detail) {
    super(detail);
    this.kind = kind;
    this.status = status;
  }

  public String kind() {
    return kind;
  }

  public int status() {
    return status;
  }
}
