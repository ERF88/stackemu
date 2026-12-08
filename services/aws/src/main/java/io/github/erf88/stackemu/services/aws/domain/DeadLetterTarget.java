package io.github.erf88.stackemu.services.aws.domain;

/** Where an SQS queue moves messages received more than {@code maxReceiveCount} times. */
public record DeadLetterTarget(String queueName, int maxReceiveCount) {}
