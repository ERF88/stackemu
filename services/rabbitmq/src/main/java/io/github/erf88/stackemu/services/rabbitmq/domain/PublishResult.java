package io.github.erf88.stackemu.services.rabbitmq.domain;

import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** {@code routed} tells whether at least one queue received the message. */
public record PublishResult(@Schema(required = true) boolean routed) {}
