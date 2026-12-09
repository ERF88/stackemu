# Changelog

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
