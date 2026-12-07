package io.github.erf88.stackemu.core.module;

/** One connection setting; {@code key} is dotted lower case, such as {@code aws.endpoint}. */
public record ConnectionInfo(String key, String label, String value) {}
