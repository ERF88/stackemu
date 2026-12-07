package io.github.erf88.stackemu.core.module;

/** A named container port and the host port it is published on by default. */
public record PortSpec(String name, int containerPort, int defaultHostPort) {}
