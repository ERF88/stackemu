package io.github.erf88.stackemu.services.kafka.domain;

public record TopicConfigEntry(String name, String value, boolean isDefault, boolean editable) {}
