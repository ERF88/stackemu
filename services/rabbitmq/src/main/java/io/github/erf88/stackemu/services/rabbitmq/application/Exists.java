package io.github.erf88.stackemu.services.rabbitmq.application;

/** Whether a queue or exchange is declared, by the 404 the management API answers when not. */
final class Exists {
  private Exists() {}

  static boolean queue(ManagementClient c, String name) {
    return found(c, QueueOperations.path(name));
  }

  static boolean exchange(ManagementClient c, String name) {
    return found(c, ExchangeOperations.path(name));
  }

  private static boolean found(ManagementClient c, String path) {
    try {
      c.get(path);
      return true;
    } catch (ManagementException e) {
      if (e.status() == 404) return false;
      throw e;
    }
  }
}
