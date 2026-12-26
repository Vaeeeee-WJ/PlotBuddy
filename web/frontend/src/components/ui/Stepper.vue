<script setup>
defineProps({
  label: { type: String, required: true },
  modelValue: { type: Number, required: true },
  min: { type: Number, default: 1 },
  max: { type: Number, default: 10 },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])

function step(delta, min, max, current) {
  const next = Math.min(max, Math.max(min, current + delta))
  if (next !== current) emit('update:modelValue', next)
}
</script>

<template>
  <div class="field">
    <span class="field__label">{{ label }}</span>
    <div class="stepper" role="group" :aria-label="label">
      <button
        type="button"
        class="stepper__btn"
        :aria-label="`减少${label}`"
        :disabled="disabled || modelValue <= min"
        @click="step(-1, min, max, modelValue)"
      >
        −
      </button>
      <span class="stepper__value" aria-live="polite">{{ modelValue }}</span>
      <button
        type="button"
        class="stepper__btn"
        :aria-label="`增加${label}`"
        :disabled="disabled || modelValue >= max"
        @click="step(1, min, max, modelValue)"
      >
        +
      </button>
    </div>
  </div>
</template>
