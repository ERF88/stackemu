package io.github.erf88.stackemu.services.aws.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.MiniStack;
import io.github.erf88.stackemu.services.aws.domain.KeyAttribute;
import io.github.erf88.stackemu.services.aws.domain.Table;
import java.util.ArrayList;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.testcontainers.containers.GenericContainer;

@EnabledIfEnvironmentVariable(named = "STACKEMU_DOCKER_TESTS", matches = "true")
class DynamoOperationsIT {
  private static final KeyAttribute ID = new KeyAttribute("id", "S");
  private static GenericContainer<?> container;
  private static AwsClients aws;
  private static DynamoOperations dynamo;

  @BeforeAll
  static void start() {
    container = MiniStack.start();
    aws = AwsClients.connect(MiniStack.endpoint(container));
    dynamo = new DynamoOperations(aws.dynamo());
  }

  @AfterAll
  static void stop() {
    aws.close();
    container.stop();
  }

  private static com.fasterxml.jackson.databind.JsonNode json(String text) throws Exception {
    return ItemJson.MAPPER.readTree(text);
  }

  @Test
  void tableLifecycle() {
    var created = dynamo.create("lifecycle", ID, new KeyAttribute("at", "N"));

    assertThat(created.name()).isEqualTo("lifecycle");
    assertThat(created.partitionKey()).isEqualTo(ID);
    assertThat(created.sortKey()).isEqualTo(new KeyAttribute("at", "N"));
    assertThat(dynamo.table("lifecycle").partitionKey()).isEqualTo(ID);
    assertThat(dynamo.tables()).extracting(Table::name).contains("lifecycle");
    assertThat(dynamo.create("simple", ID, null).sortKey()).isNull();

    dynamo.delete("lifecycle");

    assertThat(dynamo.tables()).extracting(Table::name).doesNotContain("lifecycle");
    assertThatThrownBy(() -> dynamo.table("lifecycle"))
        .isInstanceOfSatisfying(
            software.amazon.awssdk.services.dynamodb.model.ResourceNotFoundException.class,
            e -> assertThat(e.statusCode()).isEqualTo(400));
  }

  @Test
  void scanPagesWithCursor() throws Exception {
    dynamo.create("paged", ID, null);
    for (var i = 0; i < 120; i++) {
      dynamo.put("paged", json("{\"id\":\"item-%03d\"}".formatted(i)));
    }

    var first = dynamo.scan("paged", 50, null);
    var second = dynamo.scan("paged", 50, first.cursor());
    var third = dynamo.scan("paged", 50, second.cursor());

    assertThat(first.items()).hasSize(50);
    assertThat(second.items()).hasSize(50);
    assertThat(third.items()).hasSize(20);
    assertThat(first.cursor()).isNotNull().doesNotContain("=");
    assertThat(third.cursor()).isNull();
    var ids = new ArrayList<String>();
    for (var page : java.util.List.of(first, second, third)) {
      page.items().forEach(item -> ids.add(item.get("id").asText()));
    }
    assertThat(ids).doesNotHaveDuplicates().hasSize(120);
  }

  @Test
  void badCursorIsInvalidRequest() {
    dynamo.create("cursors", ID, null);

    assertThatThrownBy(() -> dynamo.scan("cursors", 10, "not a cursor!"))
        .isInstanceOfSatisfying(
            StackEmuProblem.class,
            e -> {
              assertThat(e.status()).isEqualTo(400);
              assertThat(e.getMessage()).contains("invalid cursor");
            });
  }

  @Test
  void putReplacesAndDeleteRemoves() throws Exception {
    dynamo.create("items", ID, new KeyAttribute("at", "N"));
    dynamo.put("items", json("{\"id\":\"a\",\"at\":1,\"color\":\"red\"}"));
    dynamo.put("items", json("{\"id\":\"a\",\"at\":1,\"size\":3}"));

    var items = dynamo.scan("items", 50, null).items();

    assertThat(items).hasSize(1);
    assertThat(items.get(0)).isEqualTo(json("{\"id\":\"a\",\"at\":1,\"size\":3}"));

    dynamo.deleteItem("items", json("{\"id\":\"a\",\"at\":1}"));

    assertThat(dynamo.scan("items", 50, null).items()).isEmpty();
  }

  @Test
  void putRefusesItemWithoutKey() {
    dynamo.create("keyed", ID, null);

    assertThatThrownBy(() -> dynamo.put("keyed", json("{\"name\":\"no id\"}")))
        .isInstanceOfSatisfying(StackEmuProblem.class, e -> assertThat(e.status()).isEqualTo(400));
  }

  @Test
  void numbersAndSetsSurviveTheTable() throws Exception {
    dynamo.create("exact", ID, null);
    var item =
        json(
            "{\"id\":\"n\",\"big\":12345678901234567890.123,"
                + "\"tags\":{\"$numberSet\":[1,2.5]},\"names\":{\"$stringSet\":[\"x\"]}}");

    dynamo.put("exact", item);

    var stored = dynamo.scan("exact", 50, null).items().get(0);
    assertThat(stored.get("big").decimalValue()).isEqualByComparingTo("12345678901234567890.123");
    assertThat(stored).isEqualTo(item);
  }
}
