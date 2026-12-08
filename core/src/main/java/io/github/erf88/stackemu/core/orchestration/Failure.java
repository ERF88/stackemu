package io.github.erf88.stackemu.core.orchestration;

/** A cause and a sentence the developer can act on. */
public record Failure(FailureCause cause, String detail) {}
