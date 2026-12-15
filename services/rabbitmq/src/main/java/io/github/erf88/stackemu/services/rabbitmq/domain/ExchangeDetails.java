package io.github.erf88.stackemu.services.rabbitmq.domain;

import java.util.List;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** An exchange with the bindings that have it as their source. */
public record ExchangeDetails(
    @Schema(required = true) ExchangeSummary summary,
    @Schema(required = true) double publishInRate,
    @Schema(required = true) List<BindingInfo> bindings) {
  public ExchangeDetails {
    bindings = bindings == null ? List.of() : List.copyOf(bindings);
  }
}
