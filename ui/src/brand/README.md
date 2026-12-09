# Service marks

`services.ts` is the single registry of the marks the UI shows for each service. A service module
adds its entry when it ships; replacing a mark means changing one entry here.

## License review (M0, 2026-12-07)

Read from the owners' published policies. This is a reading of public pages, not legal advice.
A row whose terms are unclear, or that do not allow use in a third-party UI, gets `own mark`:
a StackEmu-drawn mark in the same grid, with the service's name in plain text.

| Service         | Candidate source             | License of the source              | Owner policy                                                                                                                 | Logo in a third-party UI                                                              | Decision |
| --------------- | ---------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------- |
| Apache Kafka    | Simple Icons `apachekafka`   | CC0 (does not waive trademarks)    | [ASF trademark policy](https://www.apache.org/foundation/marks/), [FAQ](https://www.apache.org/foundation/marks/faq/)        | Not allowed without ASF approval; the name may be used nominatively as "Apache Kafka" | own mark |
| RabbitMQ        | Simple Icons `rabbitmq`      | CC0 (does not waive trademarks)    | [RabbitMQ trademark guidelines](https://www.rabbitmq.com/trademark-guidelines)                                               | Logos reserved to Broadcom; nominative use of the name does not extend to the logo    | own mark |
| WireMock        | none (no Simple Icons entry) | —                                  | No published trademark policy found ([wiremock.io](https://www.wiremock.io/)); Apache-2.0 grants no trademark rights         | Unclear                                                                               | own mark |
| AWS             | none (no Simple Icons entry) | —                                  | [AWS trademark guidelines](https://aws.amazon.com/trademark-guidelines/)                                                     | Fair use in plain text only, no logos                                                 | own mark |
| Amazon S3       | AWS Architecture Icons       | Licensed for architecture diagrams | [Architecture Icons](https://aws.amazon.com/architecture/icons/), [guidelines](https://aws.amazon.com/trademark-guidelines/) | Not licensed for software UIs; do not imitate AWS icons                               | own mark |
| Amazon SQS      | AWS Architecture Icons       | as above                           | as above                                                                                                                     | as above                                                                              | own mark |
| Amazon SNS      | AWS Architecture Icons       | as above                           | as above                                                                                                                     | as above                                                                              | own mark |
| Amazon DynamoDB | AWS Architecture Icons       | as above                           | as above                                                                                                                     | as above                                                                              | own mark |

## Marks in use

| Service | Mark                                           | Source                                     | Color                           |
| ------- | ---------------------------------------------- | ------------------------------------------ | ------------------------------- |
| AWS     | three stacked rounded bars (`AwsMark.tsx`, M1) | StackEmu (own mark)                        | `#ea580c`                       |
| Kafka   | Apache Kafka glyph (`KafkaMark.tsx`, M2)       | Simple Icons 15.x (`apachekafka`), CC0-1.0 | `#7c3aed` light, `#a78bfa` dark |

The AWS mark is a plain geometric drawing and imitates no AWS logo or product icon. Its label is the
plain text "AWS".

M2 ships the Simple Icons `apachekafka` glyph instead of an own mark, a departure from the M0 decision in the
table above. The CC0 license does not waive the ASF's trademark rights; the mark is shown to identify the
service and the notice in `THIRD_PARTY_NOTICES.md` applies.

## Rules for own marks

- Original shapes, not redrawn or simplified versions of the owners' logos, and no imitation of
  AWS product-icon styling.
- Names in plain text, in the owners' full form ("Apache Kafka", "Amazon S3").
- The non-affiliation notice in `THIRD_PARTY_NOTICES.md` and the README applies.
- If an owner later grants permission, add the official mark here with its source and license.
