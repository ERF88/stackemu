package io.github.erf88.stackemu.core.orchestration;

/** A named Docker volume mounted at {@code containerPath}. */
public record VolumeMount(String volume, String containerPath) {}
