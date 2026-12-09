package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.MessageAttribute;
import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;

class MessageAttributesTest {
  private static void assertRefused(Map<String, MessageAttribute> attributes, String message) {
    assertThatThrownBy(() -> MessageAttributes.check(attributes))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.status()).isEqualTo(400);
              assertThat(problem.getMessage()).isEqualTo(message);
            });
  }

  @Test
  void acceptsTheThreeTypesAndCustomSuffixes() {
    assertThatNoException()
        .isThrownBy(
            () ->
                MessageAttributes.check(
                    Map.of(
                        "s", new MessageAttribute("String", "x"),
                        "n", new MessageAttribute("Number", "-12.5e3"),
                        "b", new MessageAttribute("Binary", "AQID"),
                        "c", new MessageAttribute("String.custom", ""))));
  }

  @Test
  void refusesMissingPartsAndBadValues() {
    var missing = new HashMap<String, MessageAttribute>();
    missing.put("a", null);
    assertRefused(missing, "message attribute a needs a type and a value");
    assertRefused(
        Map.of("a", new MessageAttribute(null, "x")),
        "message attribute a needs a type and a value");
    assertRefused(
        Map.of("a", new MessageAttribute("String", null)),
        "message attribute a needs a type and a value");
    assertRefused(
        Map.of(" ", new MessageAttribute("String", "x")), "a message attribute needs a name");
    assertRefused(
        Map.of("a", new MessageAttribute("Date", "x")),
        "message attribute a must be String, Number or Binary");
    assertRefused(
        Map.of("a", new MessageAttribute("Number", "ten")), "message attribute a must be a number");
    assertRefused(
        Map.of("a", new MessageAttribute("Binary", "%%")), "message attribute a must be base64");
  }
}
