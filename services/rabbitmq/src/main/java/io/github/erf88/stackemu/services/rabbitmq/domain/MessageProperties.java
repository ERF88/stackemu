package io.github.erf88.stackemu.services.rabbitmq.domain;

/** The standard AMQP properties of a message to publish; null ones are left unset. */
public record MessageProperties(
    String contentType,
    String correlationId,
    String messageId,
    String replyTo,
    Boolean persistent,
    String expiration,
    Integer priority,
    String type,
    String appId) {}
