<script setup lang="ts">
const price = defineModel<number>({ required: true });

const format = (value: number) =>
  value ? String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';

function update(event: Event) {
  const input = event.target as HTMLInputElement;
  const caret = input.selectionStart ?? input.value.length;
  const digitsBefore = input.value.slice(0, caret).replace(/\D/g, '').length;
  const digits = input.value.replace(/\D/g, '');
  const value = Number(digits);
  // Solo pesos enteros. Se admite pegar un precio colombiano con puntos, espacios o $.
  if (!/^[\d.\s$]*$/.test(input.value) || !Number.isSafeInteger(value)) {
    input.value = format(price.value);
    return;
  }
  const formatted = format(value);
  input.value = formatted;
  let position = 0;
  let remaining = Math.max(0, digitsBefore - (digits.length - String(value).length));
  while (position < formatted.length && remaining > 0) {
    if (formatted[position] !== '.') remaining--;
    position++;
  }
  input.setSelectionRange(position, position);
  price.value = value;
}

function skipSeparator(event: InputEvent) {
  const input = event.target as HTMLInputElement;
  const position = input.selectionStart;
  if (position === null || position !== input.selectionEnd) return;
  if (event.inputType === 'deleteContentBackward' && input.value[position - 1] === '.')
    input.setSelectionRange(position - 1, position - 1);
  if (event.inputType === 'deleteContentForward' && input.value[position] === '.')
    input.setSelectionRange(position + 1, position + 1);
}
</script>

<template>
  <input
    type="text"
    inputmode="numeric"
    autocomplete="off"
    :value="format(price)"
    @beforeinput="skipSeparator"
    @input="update"
  />
</template>
