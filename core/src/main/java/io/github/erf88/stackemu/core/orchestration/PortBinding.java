package io.github.erf88.stackemu.core.orchestration;

/** A container port published on {@code hostIp:hostPort}; {@code name} is the module's port. */
public record PortBinding(String name, int containerPort, String hostIp, int hostPort) {}
