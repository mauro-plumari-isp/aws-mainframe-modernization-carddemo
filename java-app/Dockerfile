# Builds one Spring Boot module of the CardDemo reactor: docker build --build-arg MODULE=carddemo-api .
FROM maven:3.9-eclipse-temurin-21 AS build
ARG MODULE
ARG MAVEN_MIRROR_URL=""
WORKDIR /src
RUN if [ -n "$MAVEN_MIRROR_URL" ]; then mkdir -p /root/.m2 && printf '<settings><mirrors><mirror><id>mirror</id><mirrorOf>central</mirrorOf><url>%s</url></mirror></mirrors></settings>' "$MAVEN_MIRROR_URL" > /root/.m2/settings.xml; fi
COPY pom.xml .
COPY carddemo-domain/pom.xml carddemo-domain/
COPY carddemo-migrate/pom.xml carddemo-migrate/
COPY carddemo-api/pom.xml carddemo-api/
COPY carddemo-batch/pom.xml carddemo-batch/
RUN --mount=type=cache,target=/root/.m2/repository mvn -B -q -pl ${MODULE} -am dependency:go-offline -DexcludeReactor=true || true
COPY . .
RUN --mount=type=cache,target=/root/.m2/repository mvn -B -q -pl ${MODULE} -am package -DskipTests \
    && cp $(ls ${MODULE}/target/*.jar | grep -v -- '-plain' | grep -- '-exec.jar' || ls ${MODULE}/target/${MODULE}-*.jar | grep -v -- '-plain' | head -1) /app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system carddemo
USER carddemo
COPY --from=build /app.jar /app/app.jar
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
