package io.github.erf88.stackemu.services.kafka.domain;

public record GroupSummary(String group, String state, int members, long lag) {}
