<script setup lang="ts">
// sucreia.site/login: el enlace que se comparte para registrarse o ingresar. Es la misma
// pantalla de /ingresar; al terminar, la persona llega a la portada.
definePageMeta({ layout: 'auth' });
import SignIn from '@/features/account/SignIn.vue';
useHead({ title: 'Ingresar' });
</script>
<template><SignIn /></template>
