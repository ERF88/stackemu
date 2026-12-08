package io.github.erf88.stackemu.core.orchestration;

/** A container StackEmu created earlier, as found on the Docker host. */
public record ManagedContainer(String id, String serviceId, String specHash, boolean running) {}
