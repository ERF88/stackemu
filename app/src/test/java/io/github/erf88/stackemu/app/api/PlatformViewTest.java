package io.github.erf88.stackemu.app.api;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.orchestration.FailureCause;
import io.github.erf88.stackemu.core.orchestration.ServiceStatus;
import java.util.Arrays;
import java.util.Locale;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.junit.jupiter.api.Test;

class PlatformViewTest {
  private static String[] enumerationOf(Class<?> record, String component) throws Exception {
    return record.getDeclaredField(component).getAnnotation(Schema.class).enumeration();
  }

  @Test
  void documentedStatusesAreTheCoreStatuses() throws Exception {
    assertThat(enumerationOf(PlatformView.ServiceView.class, "status"))
        .containsExactlyInAnyOrder(
            Arrays.stream(ServiceStatus.values())
                .map(s -> s.name().toLowerCase(Locale.ROOT))
                .toArray(String[]::new));
  }

  @Test
  void documentedCausesAreTheCoreCauses() throws Exception {
    assertThat(enumerationOf(PlatformView.FailureView.class, "cause"))
        .containsExactlyInAnyOrder(
            Arrays.stream(FailureCause.values()).map(Enum::name).toArray(String[]::new));
  }
}
