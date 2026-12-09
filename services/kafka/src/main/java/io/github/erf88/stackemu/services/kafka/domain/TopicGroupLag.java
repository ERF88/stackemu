package io.github.erf88.stackemu.services.kafka.domain;

public record TopicGroupLag(String group, long lag) {}
