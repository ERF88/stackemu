package io.github.erf88.stackemu.services.kafka.domain;

import java.time.Instant;

public record ProducedRecord(int partition, long offset, Instant timestamp) {}
