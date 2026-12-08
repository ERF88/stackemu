package io.github.erf88.stackemu.services.aws.application;

import com.fasterxml.jackson.databind.node.ObjectNode;
import java.util.List;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** One page of a table's items as tagged JSON; {@code cursor} is null on the last page. */
public record ItemPage(
    @Schema(required = true, type = SchemaType.ARRAY, implementation = Object.class)
        List<ObjectNode> items,
    String cursor) {}
