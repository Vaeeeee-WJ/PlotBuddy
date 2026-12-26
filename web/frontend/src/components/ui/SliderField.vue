<script setup>
defineProps({
  label: { type: String, required: true },
  modelValue: { type: Number, required: true },
  min: { type: Number, default: 0 },
  max: { type: Number, default: 100 },
  step: { type: Number, default: 1 },
  unit: { type: String, default: '' },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(['update:modelValue'])
</script>

<template>
  <div class="field">
    <label class="field__label" :for="`sl-${label}`">{{ label }}</label>
    <span class="field__value">{{ modelValue }}{{ unit }}</span>
    <div class="slider" style="grid-column: 1 / -1">
      <input
        :id="`sl-${label}`"
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :value="modelValue"
        :disabled="disabled"
        :aria-label="label"
        @input="emit('update:modelValue', Number($event.target.value))"
      />
    </div>
  </div>
</template>
