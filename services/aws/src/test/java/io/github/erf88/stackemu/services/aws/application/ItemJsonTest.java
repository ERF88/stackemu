package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.KeyAttribute;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

class ItemJsonTest {
  private static final KeyAttribute PK = new KeyAttribute("id", "S");

  private static JsonNode json(String text) {
    try {
      return ItemJson.MAPPER.readTree(text);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(e);
    }
  }

  private static void assertRefused(Runnable action, String message) {
    assertThatThrownBy(action::run)
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            problem -> {
              assertThat(problem.kind()).isEqualTo("invalid-request");
              assertThat(problem.status()).isEqualTo(400);
              assertThat(problem.getMessage()).isEqualTo(message);
            });
  }

  @Test
  void roundTripsEveryType() throws Exception {
    var item =
        json(
            """
            {"id": "a", "n": 42, "price": 19.90, "ok": true, "none": null,
             "list": [1, "x", {"k": false}], "map": {"inner": ["y"]},
             "bin": {"$binary": "AQID"},
             "tags": {"$stringSet": ["a", "b"]},
             "nums": {"$numberSet": [1, 2.50]},
             "bins": {"$binarySet": ["AQID", "BAUG"]}}
            """);

    var stored = ItemJson.toItem(item, PK, null);

    assertThat(stored.get("n").n()).isEqualTo("42");
    assertThat(stored.get("bin").b().asByteArray()).containsExactly(1, 2, 3);
    assertThat(stored.get("tags").ss()).containsExactly("a", "b");
    assertThat(stored.get("nums").ns()).containsExactly("1", "2.50");
    assertThat(ItemJson.toJson(stored)).isEqualTo(item);
  }

  @Test
  void keepsNumberDigits() throws Exception {
    var stored =
        ItemJson.toItem(
            json("{\"id\": \"a\", \"big\": 12345678901234567890.123, \"p\": 19.90}"), PK, null);

    assertThat(stored.get("big").n()).isEqualTo("12345678901234567890.123");
    assertThat(stored.get("p").n()).isEqualTo("19.90");
    assertThat(ItemJson.toJson(stored).get("big").decimalValue().toPlainString())
        .isEqualTo("12345678901234567890.123");
    assertThat(ItemJson.MAPPER.writeValueAsString(ItemJson.toJson(stored)))
        .contains("12345678901234567890.123", "19.90");
  }

  @Test
  void storesNumbersWithoutExponents() throws Exception {
    var stored =
        ItemJson.toItem(
            json(
                "{\"id\": \"a\", \"small\": 0.0000001, \"e\": 1e3,"
                    + " \"nums\": {\"$numberSet\": [0.0000001, \"1e3\"]}}"),
            PK,
            null);

    assertThat(stored.get("small").n()).isEqualTo("0.0000001");
    assertThat(stored.get("e").n()).isEqualTo("1000");
    assertThat(stored.get("nums").ns()).containsExactly("0.0000001", "1000");
  }

  @Test
  @Timeout(5)
  void refusesNumbersOutsideDynamoRange() throws Exception {
    assertRefused(
        () -> ItemJson.toItem(json("{\"id\": \"a\", \"e\": 1e999999999}"), PK, null),
        "e: number is outside DynamoDB's range");
    assertRefused(
        () -> ItemJson.toItem(json("{\"id\": \"a\", \"e\": 1e-131}"), PK, null),
        "e: number is outside DynamoDB's range");
    assertRefused(
        () ->
            ItemJson.toItem(
                json("{\"id\": \"a\", \"nums\": {\"$numberSet\": [\"1e999999999\"]}}"), PK, null),
        "nums: $numberSet must hold numbers");
  }

  @Test
  void acceptsDynamoRangeLimits() throws Exception {
    var stored =
        ItemJson.toItem(
            json("{\"id\": \"a\", \"max\": 9.99e125, \"min\": -1e-130, \"z\": 0e999}"), PK, null);

    assertThat(stored.get("max").n()).hasSize(126).startsWith("999");
    assertThat(stored.get("min").n()).isEqualTo("-0." + "0".repeat(129) + "1");
    assertThat(stored.get("z").n()).isEqualTo("0");
  }

  @Test
  void refusesEmptySet() throws Exception {
    var item = json("{\"id\": \"a\", \"tags\": {\"$stringSet\": []}}");

    assertRefused(() -> ItemJson.toItem(item, PK, null), "tags: $stringSet must not be empty");
  }

  @Test
  void refusesWrongTagValue() throws Exception {
    var item = json("{\"id\": \"a\", \"nums\": {\"$numberSet\": [\"x\"]}}");

    assertRefused(() -> ItemJson.toItem(item, PK, null), "nums: $numberSet must hold numbers");
  }

  @Test
  void refusesBadBase64() throws Exception {
    var item = json("{\"id\": \"a\", \"bin\": {\"$binary\": \"%%\"}}");

    assertRefused(() -> ItemJson.toItem(item, PK, null), "bin: $binary must be base64");
  }

  @Test
  void itemMustBeAnObject() throws Exception {
    assertRefused(() -> ItemJson.toItem(json("[]"), PK, null), "an item must be a JSON object");
  }

  @Test
  void missingPartitionKey() throws Exception {
    assertRefused(
        () -> ItemJson.toItem(json("{\"x\": 1}"), PK, null), "the item has no partition key id");
  }

  @Test
  void missingSortKey() throws Exception {
    assertRefused(
        () -> ItemJson.toItem(json("{\"id\": \"a\"}"), PK, new KeyAttribute("at", "N")),
        "the item has no sort key at");
  }

  @Test
  void wrongKeyType() throws Exception {
    var numeric = new KeyAttribute("id", "N");

    assertRefused(
        () -> ItemJson.toItem(json("{\"id\": \"a\"}"), numeric, null), "id must be a number (N)");
  }

  @Test
  void emptyStringKey() throws Exception {
    assertRefused(() -> ItemJson.toItem(json("{\"id\": \"\"}"), PK, null), "id must not be empty");
  }

  @Test
  void tooLarge() throws Exception {
    var item =
        ItemJson.MAPPER.createObjectNode().put("id", "a").put("blob", "x".repeat(400 * 1024));

    assertRefused(() -> ItemJson.toItem(item, PK, null), "an item must be at most 400 KB");
  }

  @Test
  void keyHasOnlyKeyAttributes() throws Exception {
    var key = json("{\"id\": \"a\", \"extra\": 1}");

    assertRefused(() -> ItemJson.toKey(key, PK, null), "a key must hold only id");
    assertThat(ItemJson.toKey(json("{\"id\": \"a\"}"), PK, null).get("id").s()).isEqualTo("a");
  }
}
