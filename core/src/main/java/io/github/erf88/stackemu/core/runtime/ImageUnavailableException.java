package io.github.erf88.stackemu.core.runtime;

/** An image is neither present nor pullable. */
public final class ImageUnavailableException extends RuntimeException {
  private final String image;

  public ImageUnavailableException(String image, String detail) {
    super("image " + image + " is not available: " + detail);
    this.image = image;
  }

  public String image() {
    return image;
  }
}
