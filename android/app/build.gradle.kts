import com.android.build.api.artifact.ScopedArtifact
import com.android.build.api.artifact.SingleArtifact
import com.android.build.api.variant.ScopedArtifacts
import java.util.zip.ZipFile
import javax.inject.Inject

plugins {
    id("com.android.application")
}

android {
    namespace = "org.callguard.android"
    compileSdk = 36

    defaultConfig {
        applicationId = "org.callguard.android"
        minSdk = 26
        targetSdk = 36
        versionCode = providers.environmentVariable("CALLGUARD_VERSION_CODE").orNull?.toInt() ?: 1
        versionName = providers.environmentVariable("CALLGUARD_VERSION_NAME").orNull ?: "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    androidResources.noCompress += "mp3"
    buildFeatures.buildConfig = true

    val releaseKeystore = providers.environmentVariable("CALLGUARD_KEYSTORE").orNull
    if (!releaseKeystore.isNullOrBlank()) {
        signingConfigs.create("distribution") {
            storeFile = file(releaseKeystore)
            storePassword = providers.environmentVariable("CALLGUARD_STORE_PASSWORD").get()
            keyAlias = providers.environmentVariable("CALLGUARD_KEY_ALIAS").get()
            keyPassword = providers.environmentVariable("CALLGUARD_KEY_PASSWORD").get()
        }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("distribution")
    }
}

java {
    toolchain.languageVersion.set(JavaLanguageVersion.of(17))
}

kotlin {
    jvmToolchain(17)
}

abstract class PreparePracticeAssets : DefaultTask() {
    @get:InputFiles
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val inputsToCopy: ConfigurableFileCollection

    @get:OutputDirectory
    abstract val outputDirectory: DirectoryProperty

    @get:Inject
    abstract val fileOperations: FileSystemOperations

    @TaskAction
    fun copyAssets() {
        fileOperations.sync {
            from(inputsToCopy)
            into(outputDirectory)
        }
    }
}

androidComponents.onVariants { variant ->
    val practice = tasks.register<PreparePracticeAssets>(
        "prepare${variant.name.replaceFirstChar { it.uppercaseChar() }}PracticeAssets",
    ) {
        val repository = rootProject.layout.projectDirectory
        listOf("hi-parcel.mp3", "te-otp.mp3").forEach {
            inputsToCopy.from(repository.file("../public/samples/$it"))
        }
        inputsToCopy.from(repository.file("../THIRD_PARTY_NOTICES.md"))
    }
    variant.sources.assets?.addGeneratedSourceDirectory(practice, PreparePracticeAssets::outputDirectory)
}

abstract class CheckReleaseEvalIsolation : DefaultTask() {
    @get:InputFile
    @get:PathSensitive(PathSensitivity.NONE)
    abstract val manifest: RegularFileProperty

    @get:Classpath
    abstract val classJars: ListProperty<RegularFile>

    @get:Classpath
    abstract val classDirectories: ListProperty<Directory>

    @TaskAction
    fun verify() {
        val receiver = "org/callguard/android/EvalClipReceiver.class"
        val xml = manifest.get().asFile.readText()
        check("EvalClipReceiver" !in xml && "org.callguard.android.debug.EVAL_CLIP" !in xml) {
            "The release manifest contains the debug acoustic evaluation receiver or action."
        }
        check(classDirectories.get().none { it.file(receiver).asFile.exists() } &&
            classJars.get().none { jar -> ZipFile(jar.asFile).use { it.getEntry(receiver) != null } }) {
            "The release classes contain EvalClipReceiver."
        }
    }
}

androidComponents.onVariants(androidComponents.selector().withBuildType("release")) { variant ->
    val verification = tasks.register<CheckReleaseEvalIsolation>("checkReleaseEvalIsolation") {
        manifest.set(variant.artifacts.get(SingleArtifact.MERGED_MANIFEST))
    }
    variant.artifacts.forScope(ScopedArtifacts.Scope.PROJECT).use(verification)
        .toGet(ScopedArtifact.CLASSES, CheckReleaseEvalIsolation::classJars, CheckReleaseEvalIsolation::classDirectories)
    tasks.named("check").configure { dependsOn(verification) }
}

dependencies {
    implementation("androidx.javascriptengine:javascriptengine:1.1.1")
    implementation("com.alphacephei:vosk-android:0.3.75@aar")
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    testImplementation("junit:junit:4.13.2")
}
