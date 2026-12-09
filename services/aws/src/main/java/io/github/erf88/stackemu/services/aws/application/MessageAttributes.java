package io.github.erf88.stackemu.services.aws.application;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.MessageAttribute;
import java.math.BigDecimal;
import java.util.Base64;
import java.util.Map;
import software.amazon.awssdk.core.SdkBytes;

/** Checks the message attributes the console sends to SQS and SNS, so bad input is a 400. */
final class MessageAttributes {
  private MessageAttributes() {}

  static void check(Map<String, MessageAttribute> attributes) {
    attributes.forEach(MessageAttributes::check);
  }

  /** The bytes of a Binary attribute that {@link #check} accepted. */
  static SdkBytes binary(MessageAttribute attribute) {
    return SdkBytes.fromByteArray(Base64.getDecoder().decode(attribute.value()));
  }

  static boolean isBinary(MessageAttribute attribute) {
    return base(attribute.type()).equals("Binary");
  }

  private static void check(String name, MessageAttribute attribute) {
    if (name == null || name.isBlank()) throw invalid("a message attribute needs a name");
    if (attribute == null || attribute.type() == null || attribute.value() == null)
      throw invalid("message attribute " + name + " needs a type and a value");
    switch (base(attribute.type())) {
      case "String" -> {}
      case "Number" -> {
        try {
          new BigDecimal(attribute.value());
        } catch (NumberFormatException e) {
          throw invalid("message attribute " + name + " must be a number");
        }
      }
      case "Binary" -> {
        try {
          Base64.getDecoder().decode(attribute.value());
        } catch (IllegalArgumentException e) {
          throw invalid("message attribute " + name + " must be base64");
        }
      }
      default -> throw invalid("message attribute " + name + " must be String, Number or Binary");
    }
  }

  /** "Number.int" and other custom types count as their base type. */
  private static String base(String type) {
    var dot = type.indexOf('.');
    return dot < 0 ? type : type.substring(0, dot);
  }

  private static StackEmuProblem invalid(String detail) {
    return new StackEmuProblem("invalid-request", 400, detail);
  }
}
