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

dependencies {
    implementation("androidx.javascriptengine:javascriptengine:1.1.1")
    implementation("com.alphacephei:vosk-android:0.3.75@aar")
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    testImplementation("junit:junit:4.13.2")
}
