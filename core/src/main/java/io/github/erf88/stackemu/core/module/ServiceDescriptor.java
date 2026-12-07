package io.github.erf88.stackemu.core.module;

/** Identity, appearance, container, and health of a service. */
public record ServiceDescriptor(
    String id, String displayName, String color, ContainerSpec container, HealthCheck health) {}
