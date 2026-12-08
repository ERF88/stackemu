package io.github.erf88.stackemu.core.event;

import io.github.erf88.stackemu.core.orchestration.ServiceState;

/** What the console streams to the browser. */
public sealed interface PlatformEvent {
  record ServiceStateChanged(ServiceState state) implements PlatformEvent {}

  record ImagePullProgress(String serviceId, String image, int percent) implements PlatformEvent {}

  record ActivityRecorded(Activity activity) implements PlatformEvent {}

  record ServiceRemoved(String serviceId) implements PlatformEvent {}
}
