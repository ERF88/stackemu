package io.github.erf88.stackemu.services.aws.domain;

/** An SNS topic and how many subscriptions it has. */
public record Topic(String name, String arn, boolean fifo, int subscriptions) {}
