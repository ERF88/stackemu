# Changelog

## [0.3.0](https://github.com/ERF88/stackemu/compare/stackemu-v0.2.0...stackemu-v0.3.0) (2026-12-18)


### Features

* **core:** give provisioners the project directory ([2577a60](https://github.com/ERF88/stackemu/commit/2577a6018d108e9a5b6f72b3c8b2ecdfeea62506))
* **ui:** edit WireMock mocks with a form and JSON ([168904b](https://github.com/ERF88/stackemu/commit/168904b31136e070a4b427dfd6fe111c2a11b5bc))
* **ui:** open what a create dialog made, and name each create button after it ([882bf09](https://github.com/ERF88/stackemu/commit/882bf094b14eeeadeefc4929dd497ad690963b07))
* **ui:** register WireMock in the rail with its mocks ([0baf083](https://github.com/ERF88/stackemu/commit/0baf08378120b83c0235d1ba379a90f4f744ab82))
* **ui:** show the WireMock journal live with request details ([ac79081](https://github.com/ERF88/stackemu/commit/ac790812ebf840a93aa9fbfbcb74a5475347244f))
* **ui:** start every error with its kind in the chosen language ([9454675](https://github.com/ERF88/stackemu/commit/9454675d9f90a548c629d5a990362041546c45f8))
* **wiremock:** add the WireMock service module ([8d7d033](https://github.com/ERF88/stackemu/commit/8d7d033ea0620442852d868b5eaaa738cbf1879f))
* **wiremock:** import the declared mappings folder ([5e92230](https://github.com/ERF88/stackemu/commit/5e92230a75116d8e19fdeb056c0b6af6bf4d6d4f))
* **wiremock:** manage mocks and export them ([6f51859](https://github.com/ERF88/stackemu/commit/6f51859bc2413564c7987adb9c04fa1952693daf))
* **wiremock:** stream the request journal live ([5ba161c](https://github.com/ERF88/stackemu/commit/5ba161cba47efef60b521afc5a996a094c9c85c1))


### Bug Fixes

* **app:** answer a malformed request body with an invalid-request problem ([dd81956](https://github.com/ERF88/stackemu/commit/dd81956071eac5b4462c04d13afd4db46eec0e17))
* **app:** revalidate the UI page on every load and cache hashed assets for good ([4a282fc](https://github.com/ERF88/stackemu/commit/4a282fce03c3b3bfd1a08929650daa52a1aeb91f))
* **ui:** explain why a mock cannot be saved ([40e1dde](https://github.com/ERF88/stackemu/commit/40e1ddee2b035e06c2e0bdb9de55c05e98286b3c))
* **ui:** group connection details by service and name row actions ([b234b6b](https://github.com/ERF88/stackemu/commit/b234b6b15639f421a051b0c18214040f687d7ffa))
* **ui:** leave an untouched mock body as it was ([2e2c1c1](https://github.com/ERF88/stackemu/commit/2e2c1c116e638c066d4ff707ee5cb4ba2c997fb0))
* **ui:** plural purge text, live exchanges, safer publish headers, and binding feedback ([7b94533](https://github.com/ERF88/stackemu/commit/7b94533dc0898551a5545b0bd917d39b54c9e270))
* **ui:** polish the WireMock request and mock pages ([d677e91](https://github.com/ERF88/stackemu/commit/d677e91ae2959f0eac6e44663a3bc325a09f75d5))
* **ui:** start live-tail errors with their kind, and say when a purge has nothing to remove ([17b488d](https://github.com/ERF88/stackemu/commit/17b488dd2793f581ce6f8f5821cedfa420a7e5b5))
* **wiremock:** keep late journal entries in the live stream ([5228dec](https://github.com/ERF88/stackemu/commit/5228dec5e75592a4ad8864b63580570d41f668ec))
* **wiremock:** mark required fields in the mock contract ([56ed0e9](https://github.com/ERF88/stackemu/commit/56ed0e9387213567fe5252f932841e7535b6ebc7))
* **wiremock:** publish the container's 8080 on host 8089, not the reverse ([68cb27e](https://github.com/ERF88/stackemu/commit/68cb27eeb98d5c2e7651bd634e0f6140bddd4801))
* **wiremock:** refuse mapping folder files that symlink outside the project ([ffd72b8](https://github.com/ERF88/stackemu/commit/ffd72b8bccb4f4cfac0e681c5728313c4c2bb7e4))
* **wiremock:** type mock bodies as free-form objects in the API contract ([353404f](https://github.com/ERF88/stackemu/commit/353404fc3422c2a78689d90c41eee1d586f71c00))

## [0.2.0](https://github.com/ERF88/stackemu/compare/stackemu-v0.1.0...stackemu-v0.2.0) (2026-12-15)


### Features

* **core:** give services a network port and host-port placeholders in their env ([cc0786e](https://github.com/ERF88/stackemu/commit/cc0786eb9450f28fb5fadcfbdafa1e511c34a71a))
* **core:** let a service keep ports on the project network only ([0f5e2c8](https://github.com/ERF88/stackemu/commit/0f5e2c879e480f743d89150308480e7286441c0a))
* **kafka:** add the Kafka service module in KRaft mode ([99439bb](https://github.com/ERF88/stackemu/commit/99439bb434e4af41c00d724547284fe00cc9633f))
* **kafka:** create declared topics ([e8f6fe4](https://github.com/ERF88/stackemu/commit/e8f6fe4d2e4c05844492855d35e2284a93b9e385))
* **kafka:** manage topics and produce records ([3afdc03](https://github.com/ERF88/stackemu/commit/3afdc031d4974b8f5f9cf764360c00fe076c6afe))
* **kafka:** show consumer groups with lag and reset their offsets ([cb7bc9c](https://github.com/ERF88/stackemu/commit/cb7bc9ca1eb995d270c0397a86efabca7dfdc826))
* **kafka:** stream topic messages live over SSE ([ec83bca](https://github.com/ERF88/stackemu/commit/ec83bcaa2dbecdcea42b797ff71f72d674dd7d68))
* **rabbitmq:** add the RabbitMQ service module ([27dc6fe](https://github.com/ERF88/stackemu/commit/27dc6fe522af04aec9b362b8410d4c7808c6e33f))
* **rabbitmq:** declare exchanges, queues and bindings from stackemu.yaml ([de73776](https://github.com/ERF88/stackemu/commit/de73776a02270c3bc87422cc877d1eb43596d736))
* **rabbitmq:** manage queues, exchanges and bindings ([25b93ed](https://github.com/ERF88/stackemu/commit/25b93edbb0635acb3b20abf9a89a2e10e6dee7db))
* **rabbitmq:** publish messages and read them without consuming ([213dac1](https://github.com/ERF88/stackemu/commit/213dac1e2b950531d2350c74ceac127ecc09a654))
* **ui:** add LiveTable, metric sparklines and a shared service layout ([b36c744](https://github.com/ERF88/stackemu/commit/b36c744f934bf7cb978f428aec574d1efd2a6f42))
* **ui:** browse Kafka messages live, from an offset or a time ([43a4aa3](https://github.com/ERF88/stackemu/commit/43a4aa3832040854f228b2aa570df01e30163c30))
* **ui:** inspect Kafka consumer groups and reset their offsets ([2599cbc](https://github.com/ERF88/stackemu/commit/2599cbcbbc2ea9a1881444a60bd930a673d53d7d))
* **ui:** read RabbitMQ messages without consuming, publish, and manage exchanges ([eaef6cf](https://github.com/ERF88/stackemu/commit/eaef6cfa8516988d0c13d304a77a8af12bcf7040))
* **ui:** register Kafka in the rail with its topics and groups ([8a494d0](https://github.com/ERF88/stackemu/commit/8a494d0c8068a562b2755456b988772593fa1170))
* **ui:** register RabbitMQ in the rail with its queues and exchanges ([579ea7d](https://github.com/ERF88/stackemu/commit/579ea7d30b29247c8654733ed20ebe37f3c75cfb))
* **ui:** show Kafka topics with rate, partitions and config, and produce records ([524ef97](https://github.com/ERF88/stackemu/commit/524ef97b120ea1b74e6c25760faf94d5dec2b55b))
* **ui:** show RabbitMQ queues with counts, rates and bindings ([aad64d4](https://github.com/ERF88/stackemu/commit/aad64d4ebda3953b17302cd02ff15448e3628fbd))


### Bug Fixes

* **aws:** check DynamoDB precision, repeated set elements and stored item size ([03f4a9c](https://github.com/ERF88/stackemu/commit/03f4a9cebe5325c998f3f16a586adac77bba8181))
* **aws:** route nothing to a container being replaced, release clients when AWS goes away, and tell connection errors from failed requests ([0ed4d16](https://github.com/ERF88/stackemu/commit/0ed4d165df69595cacc1cbee58ec2b06959ce366))
* **aws:** validate message attributes and scan limits, report skipped subscriptions ([1554af7](https://github.com/ERF88/stackemu/commit/1554af73a04d2370e865e6f0bf1a4a0d697d8a51))
* **console:** name each remove-binding button after its binding ([102ade4](https://github.com/ERF88/stackemu/commit/102ade4e834a92c60dde4484ce1096abf0f48582))
* **core:** keep stopping services when shutdown is interrupted and remove dropped services on a port conflict ([4102efe](https://github.com/ERF88/stackemu/commit/4102efeadf0e15a73f069c6af98c26dee20a2b6b))
* **kafka:** always complete the message stream, lock the bootstrap read, report sub-second timeouts ([714d1f1](https://github.com/ERF88/stackemu/commit/714d1f1b259f33b0eb9109095a7383acd0a10576))
* **kafka:** close the admin if the producer fails, and old clients outside the lock ([e310efc](https://github.com/ERF88/stackemu/commit/e310efcacf5dbe1e3881a4265c2bf6c81f5c2857))
* **kafka:** compare partition counts by value ([498e6ab](https://github.com/ERF88/stackemu/commit/498e6abd896582f6b8c703ff3400deab3f313f09))
* **kafka:** end message streams when Kafka goes away, and read only on demand ([7c01757](https://github.com/ERF88/stackemu/commit/7c01757c49439bd0588e5f5c51783fd657331a40))
* **kafka:** keep live streams alive and close them on the pump thread ([335fb69](https://github.com/ERF88/stackemu/commit/335fb697c46e9fb6bb02bb41414a19d2f0e965db))
* **kafka:** mark always-present fields required in the API schema ([66b59e8](https://github.com/ERF88/stackemu/commit/66b59e8cc03543d097ca6d85b8ae0d4336ccc3c0))
* **kafka:** mark header values optional in the API ([528a508](https://github.com/ERF88/stackemu/commit/528a508a4031d253351021afedc54611dd7978e0))
* **kafka:** open a quiet message stream at once ([670b004](https://github.com/ERF88/stackemu/commit/670b004638d80ccb32792bc912da6c8793fe5d68))
* **kafka:** provision a topic declared twice once and report the duplicate ([3e688e0](https://github.com/ERF88/stackemu/commit/3e688e0797a8f2c37d1e031178e7dd42e0bfc65e))
* **kafka:** refuse null header keys and config values with 400 ([92d8d02](https://github.com/ERF88/stackemu/commit/92d8d02a87a9adf3bf49e9b096ef52fc907889fa))
* **rabbitmq:** refuse headers without a value when publishing ([5661909](https://github.com/ERF88/stackemu/commit/5661909d6771e0ec9e476d1664698d02a447abfd))
* **ui:** clear a failed offset reset when its dialog closes ([5bd2c93](https://github.com/ERF88/stackemu/commit/5bd2c9378ca7e13b9947eac6b0044bbc01bdc7f2))
* **ui:** close the deferred M1 console minors ([1872b01](https://github.com/ERF88/stackemu/commit/1872b012e2a84cc56d2b63056885681505d31e67))
* **ui:** draw StackEmu's own RabbitMQ mark ([abb37db](https://github.com/ERF88/stackemu/commit/abb37db23061b18bd2a890547cde80b2e1612680))
* **ui:** encode resource names in the service rail links ([fd5d7cf](https://github.com/ERF88/stackemu/commit/fd5d7cf9660cc26951ceae85d092cc3730aa38be))
* **ui:** fit service pages, tabs, tables and connection details on narrow screens ([26ed3fc](https://github.com/ERF88/stackemu/commit/26ed3fccfe223f820717b027148727744d137df7))
* **ui:** flag the start hint only after commit, explain bad partitions, polish copy ([4cc9c05](https://github.com/ERF88/stackemu/commit/4cc9c055aecce2fbe2aea19009d6561f9d6906c0))
* **ui:** give LiveTable a roving keyboard model and valid row structure ([d92ea53](https://github.com/ERF88/stackemu/commit/d92ea53439ce9e73173de6a647c886468f39d45f))
* **ui:** glide to new rows on resume and keep the tab stop on its row ([2cea39e](https://github.com/ERF88/stackemu/commit/2cea39e8b8929818c2303113d0b7b139363ef34f))
* **ui:** guard topic stream events, time out the refusal probe, flag an empty start ([037ee3f](https://github.com/ERF88/stackemu/commit/037ee3f9b693b072e31dcabb5ab2d207dd895dd1))
* **ui:** keep LiveTable safe when paused while empty ([88ea97d](https://github.com/ERF88/stackemu/commit/88ea97dfbd015303b01f4f5f48bf14f6f4dbd480))
* **ui:** keep long image references inside the service card ([1861a34](https://github.com/ERF88/stackemu/commit/1861a34c371313af08d6aaa103f06cdc44c95fd5))
* **ui:** keep the reset dialog open when a member joins; always mount the payload status ([f3f229e](https://github.com/ERF88/stackemu/commit/f3f229e82cfe3d78d144e3ae423bf9667872fce3))
* **ui:** name consumer group states in the user's language ([e263eec](https://github.com/ERF88/stackemu/commit/e263eec599da8bf5db8935f2d637fc50e977dc5a))
* **ui:** produce tombstones only when asked ([ad07a50](https://github.com/ERF88/stackemu/commit/ad07a50d5165ebc20fc80e478d828338fed06910))
* **ui:** refresh the topic after producing ([4f75022](https://github.com/ERF88/stackemu/commit/4f75022eda4a6a6b8baa0eae71a65904d7779ab1))
* **ui:** reset the live table when the stream restarts ([39f49dd](https://github.com/ERF88/stackemu/commit/39f49dd784109ba8b3bff69d143bc82652490560))
* **ui:** show why a topic stream did not open ([26be66c](https://github.com/ERF88/stackemu/commit/26be66c9f752986be3797ff2ce81bac8abdd01e5))
* **ui:** theme the editor's active line number and lead the S3 breadcrumb with its section ([c17b2e9](https://github.com/ERF88/stackemu/commit/c17b2e9891639cccd8088b6bcf1febe9451619ef))
* **ui:** topic rate restarts after a drop, whole partitions, produce answer clears on edit ([866a225](https://github.com/ERF88/stackemu/commit/866a225c6f602cc2ac942294a94502a199d9a392))
* **ui:** use an own mark for Kafka ([047cea6](https://github.com/ERF88/stackemu/commit/047cea65ff944611dc878d226552e0e0c12a4929))

## 0.1.0 (2026-12-09)


### Features

* **app:** accept only local requests ([37c37ff](https://github.com/ERF88/stackemu/commit/37c37ffc8668de91494d07bdae809bc8c29ba6b0))
* **app:** expose the platform API and event stream ([cbd5836](https://github.com/ERF88/stackemu/commit/cbd58367c2f2b337ffad2b2d45fa721520bf73d9))
* **aws:** add the AWS service module on MiniStack ([87c3d9f](https://github.com/ERF88/stackemu/commit/87c3d9ff42a07f72a7eea92c203642ae65600c59))
* **aws:** browse and edit DynamoDB items as tagged JSON ([4f3f26e](https://github.com/ERF88/stackemu/commit/4f3f26e7e6fdd4368878bd410dd9bb3a401eb1fe))
* **aws:** browse, upload, download and delete S3 objects ([8b1f037](https://github.com/ERF88/stackemu/commit/8b1f03771c69ee1142654da81c1e9935e53febea))
* **aws:** convert DynamoDB items to and from tagged JSON ([1a21f09](https://github.com/ERF88/stackemu/commit/1a21f0976b69abae7a11660a745f5c730c0e81b8))
* **aws:** manage SNS topics, queue subscriptions and publishing ([da85795](https://github.com/ERF88/stackemu/commit/da85795bbe8c4e50502df0063fa338f76ceec205))
* **aws:** manage SQS queues and messages ([b9f9a66](https://github.com/ERF88/stackemu/commit/b9f9a66895dbf8f33b45a4c4e2df7ed451bd4983))
* **aws:** provision declared buckets, queues, topics and tables ([04f2258](https://github.com/ERF88/stackemu/commit/04f225875fc803ec9e0daa360d04a836737c5cff))
* **core:** define the service module contract ([530867a](https://github.com/ERF88/stackemu/commit/530867a54f7c272d743b50c0071f060d6ec81549))
* **core:** load and validate stackemu.yaml ([6acc8f8](https://github.com/ERF88/stackemu/commit/6acc8f8cb086e33d5262c63a9b7310adc6bd12ed))
* **core:** orchestrate services and publish platform events ([f2569d4](https://github.com/ERF88/stackemu/commit/f2569d44dacf3e9fa4c3690f8c01807b8c9e8402))
* **core:** plan reconciliation from the desired state ([9bf2900](https://github.com/ERF88/stackemu/commit/9bf2900ee242b82d1885faf48b0bf9c0f4234a1e))
* **runtime-docker:** drive containers through the Docker Engine API ([2c5898e](https://github.com/ERF88/stackemu/commit/2c5898e33b2df514c49c94fdd7a75de468e9aec8))
* **ui:** add resource list, header, metric card, confirm dialog and payload editor ([52d598a](https://github.com/ERF88/stackemu/commit/52d598a0cc7e1e8e0f6b7ea328eb9b2544bc1e09))
* **ui:** add tokens, themes, languages and the API client ([79589d0](https://github.com/ERF88/stackemu/commit/79589d0d6d54f57faaf72e4467c72e34a4db4acb))
* **ui:** browse and edit DynamoDB items ([157d3d3](https://github.com/ERF88/stackemu/commit/157d3d3a5615525105c2f13acbeb8b9a25dca027))
* **ui:** browse, preview, upload and delete S3 objects ([5da8714](https://github.com/ERF88/stackemu/commit/5da87146bf3ab7dae60425426404f5f68bca0788))
* **ui:** build the design-system components ([8b75974](https://github.com/ERF88/stackemu/commit/8b7597440996c927d344782badbb1d7a6a1133b1))
* **ui:** inspect SQS queues and send, peek, receive and delete messages ([87a1f23](https://github.com/ERF88/stackemu/commit/87a1f236c7414fb42420b95bd94f04a15931b11a))
* **ui:** manage SNS topics, subscriptions and publishing ([772b215](https://github.com/ERF88/stackemu/commit/772b215cef9c368377fc6b25c81d80b467f15675))
* **ui:** register AWS in the rail with its resource list ([6c4a467](https://github.com/ERF88/stackemu/commit/6c4a467755333aeed2bf83a4d76066d377679403))
* **ui:** show the platform overview ([2c554cc](https://github.com/ERF88/stackemu/commit/2c554ccea547f1f1667ae7a7130eca660df9e813))


### Bug Fixes

* **app:** describe the API precisely and buffer event streams ([f5f693c](https://github.com/ERF88/stackemu/commit/f5f693c5dc6dc5f2c27798affa6bc0368c5b3ba3))
* **aws:** document queue purge as 204 ([b9aeebf](https://github.com/ERF88/stackemu/commit/b9aeebfd61fab2d96891eb26f4ad491ab3922c48))
* **aws:** keep DynamoDB numbers in plain notation ([9cc6555](https://github.com/ERF88/stackemu/commit/9cc6555d75d00e4e68c6629d0b679608289a4156))
* **aws:** refuse DynamoDB numbers outside the supported range ([5bc2e45](https://github.com/ERF88/stackemu/commit/5bc2e45b5aa615263ca3b9b4417f09639378f342))
* **aws:** say why AWS is not ready in the service-not-ready problem ([259d387](https://github.com/ERF88/stackemu/commit/259d387fd726b31b9cbe8a32fde0d00cef324153))
* **aws:** serve an object with a malformed content type as octet-stream ([7a9afb5](https://github.com/ERF88/stackemu/commit/7a9afb53eb29c9ab919b297281ea330d75e89c42))
* **aws:** type the bucket creation response and validate its name ([ba97abd](https://github.com/ERF88/stackemu/commit/ba97abd1f89316d79c0cb381f36de5077bc7ed7d))
* **core:** make the connection lookup safe across threads ([24f16a5](https://github.com/ERF88/stackemu/commit/24f16a5e7a95f876f3bacc286bb9f8019833be07))
* **core:** name the removal event like the other events ([b103fb7](https://github.com/ERF88/stackemu/commit/b103fb79c1d095cecfca60ac0c0a503ad2b2b5f2))
* **core:** publish service removal, keep ready services steady on reload, explain port conflicts ([b1b7e32](https://github.com/ERF88/stackemu/commit/b1b7e32d9596cce05a255c32122b37449c1d5ca8))
* **core:** stop services in parallel under one shutdown deadline ([a316450](https://github.com/ERF88/stackemu/commit/a3164504a51da47d0c256e0d6664b1fd807378b4))
* survive unexpected Docker errors and harden config and events ([b350362](https://github.com/ERF88/stackemu/commit/b350362b5dfcdccc207e67d368d19c9222f44fab))
* **ui:** default buttons to type button and remount the queue page per queue ([cf710fe](https://github.com/ERF88/stackemu/commit/cf710fe6173793065e87499a93a186fa9afae3d6))
* **ui:** keep changed DynamoDB numbers intact across refetches ([d5e296e](https://github.com/ERF88/stackemu/commit/d5e296efd69f7f623bc9508f6f5d579ee13978bd))
* **ui:** keep unsubscribe errors inside their own dialog ([fb2f3f6](https://github.com/ERF88/stackemu/commit/fb2f3f660844d4566e007c22a917301e998db11f))
* **ui:** list every failed upload and let maximum messages be typed ([388c3e5](https://github.com/ERF88/stackemu/commit/388c3e51bf98db714be5e4a00a5d5ec3f175020c))
* **ui:** parse DynamoDB items losslessly and compare keys semantically ([fa9f387](https://github.com/ERF88/stackemu/commit/fa9f3874265295057a3f6bede51a381ee8a28963))
* **ui:** recover the AWS console once AWS is ready and name the next step ([ad4b930](https://github.com/ERF88/stackemu/commit/ad4b930485c4e23a520dcd8863a2f32b584d4f83))
* **ui:** reset type-to-confirm and format payloads without changing numbers ([f798e87](https://github.com/ERF88/stackemu/commit/f798e877b05a9301c971f3a82e78a9c24adda03e))

## Changelog

All notable changes to StackEmu are recorded here. This file is maintained by
[release-please](https://github.com/googleapis/release-please) from Conventional Commits.
