import { ref } from 'vue'

export function useMotionDetector() {
  const isMoving = ref(false)
  const motionScore = ref(0)
  const isStable = ref(true)
  const stabilityProgress = ref(0) // 0 to 100%

  let prevLuminance: Uint8ClampedArray | null = null
  let animationFrameId: number | null = null
  let hiddenCanvas: HTMLCanvasElement | null = null
  let hiddenContext: CanvasRenderingContext2D | null = null

  // Motion Detection parameters
  const analyzeWidth = 32
  const analyzeHeight = 24
  
  let motionThreshold = 1.8 // MAD score threshold for motion
  let stabilityDurationMs = 1500 // Time of stable frame needed to trigger snap
  let cooldownDurationMs = 3000 // Cooldown time after triggering a snap to avoid duplicate snaps
  
  let stableStartTime: number | null = null
  let lastTriggerTime = 0
  let isCooldown = false

  const startDetection = (
    video: HTMLVideoElement,
    options: {
      threshold?: number
      stabilityMs?: number
      cooldownMs?: number
      onStable?: () => void
      onMotionDetected?: () => void
    } = {}
  ) => {
    // Stop any existing detection loop
    stopDetection()

    // Apply options
    if (options.threshold !== undefined) motionThreshold = options.threshold
    if (options.stabilityMs !== undefined) stabilityDurationMs = options.stabilityMs
    if (options.cooldownMs !== undefined) cooldownDurationMs = options.cooldownMs

    // Setup canvas
    hiddenCanvas = document.createElement('canvas')
    hiddenCanvas.width = analyzeWidth
    hiddenCanvas.height = analyzeHeight
    hiddenContext = hiddenCanvas.getContext('2d')

    prevLuminance = null
    stableStartTime = null
    isMoving.value = false
    motionScore.value = 0
    isStable.value = true
    stabilityProgress.value = 0
    isCooldown = false
    lastTriggerTime = 0

    const detect = () => {
      if (!video || video.paused || video.ended || !hiddenContext) {
        animationFrameId = requestAnimationFrame(detect)
        return
      }

      // Draw downscaled video frame to hidden canvas
      hiddenContext.drawImage(video, 0, 0, analyzeWidth, analyzeHeight)
      
      let imgData;
      try {
        imgData = hiddenContext.getImageData(0, 0, analyzeWidth, analyzeHeight)
      } catch (e) {
        // Guard against CORS issues or security exceptions in browser mock camera setups
        animationFrameId = requestAnimationFrame(detect)
        return
      }
      
      const data = imgData.data
      const length = analyzeWidth * analyzeHeight

      // Compute luminance map
      const currentLuminance = new Uint8ClampedArray(length)
      for (let i = 0; i < length; i++) {
        const r = data[i * 4]
        const g = data[i * 4 + 1]
        const b = data[i * 4 + 2]
        // Standard relative luminance formula
        currentLuminance[i] = 0.299 * r + 0.587 * g + 0.114 * b
      }

      const now = Date.now()

      if (prevLuminance) {
        // Compute mean absolute difference (MAD)
        let totalDifference = 0
        for (let i = 0; i < length; i++) {
          totalDifference += Math.abs(currentLuminance[i] - prevLuminance[i])
        }
        const diff = totalDifference / length
        motionScore.value = Number(diff.toFixed(2))

        // Determine moving state
        const moving = diff > motionThreshold
        if (moving) {
          isMoving.value = true
          isStable.value = false
          stableStartTime = null
          stabilityProgress.value = 0

          if (options.onMotionDetected) {
            options.onMotionDetected()
          }
        } else {
          isMoving.value = false
          
          // Start stability timer
          if (!stableStartTime) {
            stableStartTime = now
          }

          const timeStable = now - stableStartTime
          
          // Check if cooldown is active
          if (isCooldown) {
            if (now - lastTriggerTime > cooldownDurationMs) {
              isCooldown = false
            }
          }

          if (!isCooldown) {
            // Update progress
            const progress = Math.min(100, (timeStable / stabilityDurationMs) * 100)
            stabilityProgress.value = Math.round(progress)

            if (timeStable >= stabilityDurationMs) {
              isStable.value = true
              stabilityProgress.value = 100
              isCooldown = true
              lastTriggerTime = now
              stableStartTime = null // reset stable start
              
              if (options.onStable) {
                options.onStable()
              }
            }
          } else {
            stabilityProgress.value = 0
            isStable.value = true
          }
        }
      }

      prevLuminance = currentLuminance
      animationFrameId = requestAnimationFrame(detect)
    }

    // Start detection loop
    animationFrameId = requestAnimationFrame(detect)
  }

  const stopDetection = () => {
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId)
      animationFrameId = null
    }
    prevLuminance = null
    hiddenCanvas = null
    hiddenContext = null
  }

  return {
    isMoving,
    motionScore,
    isStable,
    stabilityProgress,
    startDetection,
    stopDetection
  }
}
