package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.cfg.JsonNodeFeature;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.databind.node.BigIntegerNode;
import com.fasterxml.jackson.databind.node.DecimalNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.KeyAttribute;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;

/**
 * Converts DynamoDB items to and from tagged JSON: plain JSON for S, N, BOOL, NULL, L and M, and
 * single-key objects ({@code $binary}, {@code $stringSet}, {@code $numberSet}, {@code $binarySet})
 * for the types JSON cannot express. Numbers keep their exact digits.
 */
public final class ItemJson {
  /** Parses bodies without losing number digits. */
  public static final ObjectMapper MAPPER =
      JsonMapper.builder()
          .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
          .enable(DeserializationFeature.USE_BIG_INTEGER_FOR_INTS)
          .disable(JsonNodeFeature.STRIP_TRAILING_BIGDECIMAL_ZEROES)
          .build();

  private static final int MAX_ITEM_BYTES = 400 * 1024;

  private ItemJson() {}

  public static Map<String, AttributeValue> toItem(
      JsonNode item, KeyAttribute pk, KeyAttribute sk) {
    if (!item.isObject()) {
      throw invalid("an item must be a JSON object");
    }
    if (sizeOf(item) > MAX_ITEM_BYTES) {
      throw invalid("an item must be at most 400 KB");
    }
    var converted = convertFields(item);
    requireKey(converted, pk, "partition key", "item");
    if (sk != null) {
      requireKey(converted, sk, "sort key", "item");
    }
    return converted;
  }

  public static Map<String, AttributeValue> toKey(JsonNode key, KeyAttribute pk, KeyAttribute sk) {
    if (!key.isObject()) {
      throw invalid("a key must be a JSON object");
    }
    var converted = convertFields(key);
    requireKey(converted, pk, "partition key", "key");
    if (sk != null) {
      requireKey(converted, sk, "sort key", "key");
    }
    var allowed = sk == null ? List.of(pk.name()) : List.of(pk.name(), sk.name());
    if (!allowed.containsAll(converted.keySet())) {
      throw invalid("a key must hold only " + String.join(" and ", allowed));
    }
    return converted;
  }

  public static ObjectNode toJson(Map<String, AttributeValue> item) {
    var json = MAPPER.createObjectNode();
    item.forEach((name, value) -> json.set(name, toJson(value)));
    return json;
  }

  private static int sizeOf(JsonNode item) {
    try {
      return MAPPER.writeValueAsBytes(item).length;
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
  }

  private static Map<String, AttributeValue> convertFields(JsonNode object) {
    var converted = new LinkedHashMap<String, AttributeValue>();
    object
        .fields()
        .forEachRemaining(
            field -> converted.put(field.getKey(), convert(field.getValue(), field.getKey())));
    return converted;
  }

  private static void requireKey(
      Map<String, AttributeValue> converted, KeyAttribute key, String role, String subject) {
    var value = converted.get(key.name());
    if (value == null) {
      throw invalid("the " + subject + " has no " + role + " " + key.name());
    }
    var ok =
        switch (key.type()) {
          case "S" -> value.s() != null;
          case "N" -> value.n() != null;
          default -> value.b() != null;
        };
    if (!ok) {
      var kind =
          switch (key.type()) {
            case "S" -> "a string";
            case "N" -> "a number";
            default -> "binary";
          };
      throw invalid(key.name() + " must be " + kind + " (" + key.type() + ")");
    }
    var empty =
        switch (key.type()) {
          case "S" -> value.s().isEmpty();
          case "B" -> value.b().asByteArrayUnsafe().length == 0;
          default -> false;
        };
    if (empty) {
      throw invalid(key.name() + " must not be empty");
    }
  }

  private static AttributeValue convert(JsonNode node, String attribute) {
    if (node.isTextual()) {
      return AttributeValue.fromS(node.textValue());
    }
    if (node.isNumber()) {
      var plain = plain(node.decimalValue());
      if (plain == null) {
        throw invalid(attribute + ": number is outside DynamoDB's range");
      }
      return AttributeValue.fromN(plain);
    }
    if (node.isBoolean()) {
      return AttributeValue.fromBool(node.booleanValue());
    }
    if (node.isNull()) {
      return AttributeValue.fromNul(true);
    }
    if (node.isArray()) {
      var items = new ArrayList<AttributeValue>();
      node.forEach(element -> items.add(convert(element, attribute)));
      return AttributeValue.fromL(items);
    }
    if (node.size() == 1) {
      var field = node.fields().next();
      if (field.getKey().startsWith("$")) {
        return convertTag(field.getKey(), field.getValue(), attribute);
      }
    }
    var members = new LinkedHashMap<String, AttributeValue>();
    node.fields()
        .forEachRemaining(
            field -> members.put(field.getKey(), convert(field.getValue(), attribute)));
    return AttributeValue.fromM(members);
  }

  private static AttributeValue convertTag(String tag, JsonNode value, String attribute) {
    return switch (tag) {
      case "$binary" -> AttributeValue.fromB(binary(value, tag, attribute));
      case "$stringSet" ->
          AttributeValue.fromSs(
              elements(
                  value,
                  tag,
                  attribute,
                  "strings",
                  element -> element.isTextual() ? element.textValue() : null));
      case "$numberSet" ->
          AttributeValue.fromNs(elements(value, tag, attribute, "numbers", ItemJson::numberText));
      case "$binarySet" ->
          AttributeValue.fromBs(
              elements(
                  value,
                  tag,
                  attribute,
                  "base64 strings",
                  element -> element.isTextual() ? decode(element.textValue()) : null));
      default -> throw invalid(attribute + ": unknown tag " + tag);
    };
  }

  private static SdkBytes binary(JsonNode value, String tag, String attribute) {
    var bytes = value.isTextual() ? decode(value.textValue()) : null;
    if (bytes == null) {
      throw invalid(attribute + ": " + tag + " must be base64");
    }
    return bytes;
  }

  private static SdkBytes decode(String base64) {
    try {
      return SdkBytes.fromByteArray(Base64.getDecoder().decode(base64));
    } catch (IllegalArgumentException e) {
      return null;
    }
  }

  private static String numberText(JsonNode element) {
    if (element.isNumber()) {
      return plain(element.decimalValue());
    }
    if (element.isTextual()) {
      try {
        return plain(new BigDecimal(element.textValue()));
      } catch (NumberFormatException e) {
        return null;
      }
    }
    return null;
  }

  /**
   * The number in plain notation, or null outside DynamoDB's magnitude range (1E-130 to 1E+126),
   * checked first so a huge exponent cannot expand into millions of digits.
   */
  private static String plain(BigDecimal number) {
    if (number.signum() == 0) {
      return "0";
    }
    var exponent = number.precision() - number.scale() - 1;
    return exponent < -130 || exponent > 125 ? null : number.toPlainString();
  }

  private static <T> List<T> elements(
      JsonNode value, String tag, String attribute, String expected, Function<JsonNode, T> parse) {
    if (!value.isArray()) {
      throw invalid(attribute + ": " + tag + " must be an array");
    }
    if (value.isEmpty()) {
      throw invalid(attribute + ": " + tag + " must not be empty");
    }
    var parsed = new ArrayList<T>();
    for (var element : value) {
      var item = parse.apply(element);
      if (item == null) {
        throw invalid(attribute + ": " + tag + " must hold " + expected);
      }
      parsed.add(item);
    }
    return parsed;
  }

  private static JsonNode toJson(AttributeValue value) {
    return switch (value.type()) {
      case S -> MAPPER.getNodeFactory().textNode(value.s());
      case N -> number(value.n());
      case BOOL -> MAPPER.getNodeFactory().booleanNode(value.bool());
      case NUL -> MAPPER.getNodeFactory().nullNode();
      case L -> {
        var array = MAPPER.createArrayNode();
        value.l().forEach(element -> array.add(toJson(element)));
        yield array;
      }
      case M -> toJson(value.m());
      case B -> tag("$binary", MAPPER.getNodeFactory().textNode(base64(value.b())));
      case SS -> {
        var array = MAPPER.createArrayNode();
        value.ss().forEach(array::add);
        yield tag("$stringSet", array);
      }
      case NS -> {
        var array = MAPPER.createArrayNode();
        value.ns().forEach(number -> array.add(number(number)));
        yield tag("$numberSet", array);
      }
      case BS -> {
        var array = MAPPER.createArrayNode();
        value.bs().forEach(bytes -> array.add(base64(bytes)));
        yield tag("$binarySet", array);
      }
      default -> throw new IllegalStateException("Unsupported DynamoDB type " + value.type());
    };
  }

  /**
   * Integers come back as integers and everything else as exact decimals, as the parser reads them.
   */
  private static JsonNode number(String text) {
    var decimal = new BigDecimal(text);
    return decimal.scale() == 0
        ? BigIntegerNode.valueOf(decimal.toBigInteger())
        : DecimalNode.valueOf(decimal);
  }

  private static ObjectNode tag(String name, JsonNode value) {
    return MAPPER.createObjectNode().set(name, value);
  }

  private static String base64(SdkBytes bytes) {
    return Base64.getEncoder().encodeToString(bytes.asByteArrayUnsafe());
  }

  private static StackEmuProblem invalid(String detail) {
    return new StackEmuProblem("invalid-request", 400, detail);
  }
}
