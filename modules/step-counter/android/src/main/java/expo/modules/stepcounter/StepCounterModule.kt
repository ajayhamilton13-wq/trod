package expo.modules.stepcounter

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Reads the phone's hardware step counter (total steps since the phone last restarted).
 * Unlike expo-sensors, it keeps listening while the app is in the background.
 */
class StepCounterModule : Module(), SensorEventListener {
  @Volatile private var latestReading: Double? = null
  private var listening = false

  private fun sensorManager(): SensorManager? =
    appContext.reactContext?.getSystemService(Context.SENSOR_SERVICE) as? SensorManager

  private fun startListening(): Boolean {
    if (listening) return true
    val manager = sensorManager() ?: return false
    val sensor = manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return false
    latestReading = null
    listening = manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
    return listening
  }

  private fun stopListening() {
    if (listening) sensorManager()?.unregisterListener(this)
    listening = false
    latestReading = null
  }

  override fun definition() = ModuleDefinition {
    Name("StepCounter")

    Function("start") { startListening() }

    Function("stop") { stopListening() }

    Function("latest") { latestReading }

    OnDestroy { stopListening() }
  }

  override fun onSensorChanged(event: SensorEvent) {
    latestReading = event.values[0].toDouble()
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
}
