package io.github.erf88.stackemu.app.api;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.erf88.stackemu.core.event.PlatformEvent;
import io.smallrye.mutiny.helpers.test.AssertSubscriber;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;

class EventStreamTest {
  @Test
  void aSlowSubscriberSurvivesABurst() {
    var stream = new EventStream();
    var subscriber = stream.events().subscribe().withSubscriber(AssertSubscriber.create(1));

    for (var i = 0; i < 100; i++)
      stream.publish(new PlatformEvent.ImagePullProgress("alpha", "image", i));
    subscriber.request(1000);

    assertThat(subscriber.getFailure()).isNull();
    assertThat(subscriber.getItems()).hasSize(100);
  }

  @Test
  void eventsPublishedFromManyThreadsAllArrive() throws Exception {
    var threads = 8;
    var each = 5_000;
    for (var round = 0; round < 20; round++) {
      var stream = new EventStream();
      var subscriber =
          stream.events().subscribe().withSubscriber(AssertSubscriber.create(Long.MAX_VALUE));
      var start = new CountDownLatch(1);
      try (var pool = Executors.newFixedThreadPool(threads)) {
        for (var t = 0; t < threads; t++)
          pool.submit(
              () -> {
                start.await();
                for (var i = 0; i < each; i++)
                  stream.publish(new PlatformEvent.ImagePullProgress("alpha", "image", i));
                return null;
              });
        start.countDown();
      }

      assertThat(subscriber.getFailure()).as("round %d", round).isNull();
      assertThat(subscriber.getItems()).as("round %d", round).hasSize(threads * each);
    }
  }
}
