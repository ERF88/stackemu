package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import io.github.erf88.stackemu.core.problem.StackEmuProblem;
import io.github.erf88.stackemu.services.aws.domain.KeyAttribute;
import io.github.erf88.stackemu.services.aws.domain.Table;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import software.amazon.awssdk.services.dynamodb.DynamoDbClient;
import software.amazon.awssdk.services.dynamodb.model.AttributeDefinition;
import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.BillingMode;
import software.amazon.awssdk.services.dynamodb.model.KeySchemaElement;
import software.amazon.awssdk.services.dynamodb.model.KeyType;
import software.amazon.awssdk.services.dynamodb.model.TableDescription;

/** What the console does with DynamoDB; SDK errors are left to the REST layer's translator. */
public class DynamoOperations {
  private final DynamoDbClient dynamo;

  public DynamoOperations(DynamoDbClient dynamo) {
    this.dynamo = dynamo;
  }

  public List<Table> tables() {
    return dynamo.listTablesPaginator().tableNames().stream().map(this::table).toList();
  }

  public Table table(String name) {
    return toTable(describe(name));
  }

  public Table create(String name, KeyAttribute pk, KeyAttribute sk) {
    var keys = new ArrayList<KeyAttribute>(List.of(pk));
    var schema = new ArrayList<KeySchemaElement>(List.of(keySchema(pk, KeyType.HASH)));
    if (sk != null) {
      keys.add(sk);
      schema.add(keySchema(sk, KeyType.RANGE));
    }
    var definitions =
        keys.stream()
            .map(
                key ->
                    AttributeDefinition.builder()
                        .attributeName(key.name())
                        .attributeType(key.type())
                        .build())
            .toList();
    return toTable(
        dynamo
            .createTable(
                request ->
                    request
                        .tableName(name)
                        .billingMode(BillingMode.PAY_PER_REQUEST)
                        .attributeDefinitions(definitions)
                        .keySchema(schema))
            .tableDescription());
  }

  public void delete(String name) {
    dynamo.deleteTable(request -> request.tableName(name));
  }

  /** One page of items; pass the previous page's cursor for the next. */
  public ItemPage scan(String table, int limit, String cursor) {
    var start = cursor == null || cursor.isEmpty() ? null : startKey(table, cursor);
    var page =
        dynamo.scan(request -> request.tableName(table).limit(limit).exclusiveStartKey(start));
    return new ItemPage(
        page.items().stream().map(ItemJson::toJson).toList(),
        page.hasLastEvaluatedKey() ? encode(page.lastEvaluatedKey()) : null);
  }

  /** Stores the item, replacing any item with the same key. */
  public void put(String table, JsonNode item) {
    var keys = Keys.of(describe(table));
    var converted = ItemJson.toItem(item, keys.pk(), keys.sk());
    dynamo.putItem(request -> request.tableName(table).item(converted));
  }

  public void deleteItem(String table, JsonNode key) {
    var keys = Keys.of(describe(table));
    var converted = ItemJson.toKey(key, keys.pk(), keys.sk());
    dynamo.deleteItem(request -> request.tableName(table).key(converted));
  }

  private TableDescription describe(String name) {
    return dynamo.describeTable(request -> request.tableName(name)).table();
  }

  private Map<String, AttributeValue> startKey(String table, String cursor) {
    var keys = Keys.of(describe(table));
    try {
      var json = ItemJson.MAPPER.readTree(Base64.getUrlDecoder().decode(cursor));
      return ItemJson.toKey(json, keys.pk(), keys.sk());
    } catch (IllegalArgumentException | StackEmuProblem | java.io.IOException e) {
      throw new StackEmuProblem("invalid-request", 400, "invalid cursor");
    }
  }

  private static String encode(Map<String, AttributeValue> key) {
    try {
      var json = ItemJson.MAPPER.writeValueAsString(ItemJson.toJson(key));
      return Base64.getUrlEncoder()
          .withoutPadding()
          .encodeToString(json.getBytes(StandardCharsets.UTF_8));
    } catch (JsonProcessingException e) {
      throw new IllegalStateException(e);
    }
  }

  private static KeySchemaElement keySchema(KeyAttribute key, KeyType type) {
    return KeySchemaElement.builder().attributeName(key.name()).keyType(type).build();
  }

  private static Table toTable(TableDescription description) {
    var keys = Keys.of(description);
    return new Table(
        description.tableName(),
        description.tableStatusAsString(),
        description.itemCount() == null ? 0 : description.itemCount(),
        keys.pk(),
        keys.sk());
  }

  /** A table's key attributes, read from its description; {@code sk} is null without a sort key. */
  private record Keys(KeyAttribute pk, KeyAttribute sk) {
    static Keys of(TableDescription description) {
      KeyAttribute pk = null;
      KeyAttribute sk = null;
      for (var element : description.keySchema()) {
        var type =
            description.attributeDefinitions().stream()
                .filter(definition -> definition.attributeName().equals(element.attributeName()))
                .findFirst()
                .orElseThrow()
                .attributeTypeAsString();
        var key = new KeyAttribute(element.attributeName(), type);
        if (element.keyType() == KeyType.HASH) pk = key;
        else sk = key;
      }
      return new Keys(pk, sk);
    }
  }
}
