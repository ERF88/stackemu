package io.github.erf88.stackemu;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import org.junit.jupiter.api.Test;

class ArchitectureTest {
  private static final JavaClasses CLASSES =
      new ClassFileImporter()
          .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
          .importPackages("io.github.erf88.stackemu");

  @Test
  void coreHasNoFrameworkDependencies() {
    noClasses()
        .that()
        .resideInAPackage("..stackemu.core..")
        .should()
        .dependOnClassesThat()
        .resideInAnyPackage(
            "io.quarkus..",
            "jakarta..",
            "com.github.dockerjava..",
            "..stackemu.runtime..",
            "..stackemu.app..")
        .check(CLASSES);
  }

  @Test
  void runtimeDependsOnlyOnCore() {
    noClasses()
        .that()
        .resideInAPackage("..stackemu.runtime..")
        .should()
        .dependOnClassesThat()
        .resideInAnyPackage("..stackemu.app..", "io.quarkus..")
        .check(CLASSES);
  }

  @Test
  void apiDoesNotReachDocker() {
    noClasses()
        .that()
        .resideInAPackage("..stackemu.app.api..")
        .should()
        .dependOnClassesThat()
        .resideInAnyPackage("com.github.dockerjava..", "..stackemu.runtime..")
        .check(CLASSES);
  }
}
