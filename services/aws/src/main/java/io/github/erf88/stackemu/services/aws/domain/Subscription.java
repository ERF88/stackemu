package io.github.erf88.stackemu.services.aws.domain;

/** An SNS subscription. */
public record Subscription(String arn, String protocol, String endpoint) {}
