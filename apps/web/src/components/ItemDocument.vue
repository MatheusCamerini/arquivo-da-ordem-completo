<script setup lang="ts">
import { type DocumentDto, type DocumentSummaryDto, MAX_DOCUMENT_BYTES } from '@ordem/shared';
import { computed, ref, useTemplateRef } from 'vue';
import { useRoute } from 'vue-router';
import { api, upload } from '../api';

const props = defineProps<{ docId?: string; master: boolean; itemName: string }>();
const emit = defineEmits<{ update: [docId: string | undefined] }>();
const route = useRoute();
const base = computed(() => `/campaigns/${route.params.id}/documents`);

const dialog = useTemplateRef('dialog');
const shown = ref(false);
const editing = ref(false);
const doc = ref<DocumentDto | null>(null);
const others = ref<DocumentSummaryDto[]>([]);
const title = ref('');
const body = ref('');
const file = ref<File | null>(null);
const dropFile = ref(false);
const error = ref('');
const busy = ref(false);

async function run(job: () => Promise<unknown>) {
  busy.value = true;
  error.value = '';
  try {
    await job();
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Não foi possível';
  } finally {
    busy.value = false;
  }
}
function fill(d: DocumentDto | null) {
  doc.value = d;
  title.value = d?.title ?? props.itemName;
  body.value = d?.body ?? '';
  file.value = null;
  dropFile.value = false;
}
function open(edit: boolean) {
  shown.value = true;
  editing.value = edit;
  fill(null);
  dialog.value!.showModal();
  void run(async () => {
    if (props.docId) fill(await api<DocumentDto>('GET', `${base.value}/${props.docId}`));
    else others.value = await api<DocumentSummaryDto[]>('GET', base.value);
  });
}
const close = () => dialog.value!.close();
function pick(event: Event) {
  const chosen = (event.target as HTMLInputElement).files?.[0] ?? null;
  error.value = chosen && chosen.size > MAX_DOCUMENT_BYTES ? 'O arquivo passa de 5 MB' : '';
  file.value = error.value ? null : chosen;
}
const save = () =>
  run(async () => {
    const input = { title: title.value.trim(), body: body.value };
    let id = doc.value?.id;
    if (id) await api('PATCH', `${base.value}/${id}`, input);
    else {
      id = (await api<{ id: string }>('POST', base.value, input)).id;
      // Já fica preso ao item: se o arquivo falhar, dá para tentar de novo sem duplicar.
      doc.value = { id, ...input };
      emit('update', id);
    }
    if (file.value) await upload(`${base.value}/${id}/file`, file.value);
    else if (dropFile.value) await api('DELETE', `${base.value}/${id}/file`);
    close();
  });
const reuse = (event: Event) => {
  const id = (event.target as HTMLSelectElement).value;
  if (!id) return;
  emit('update', id);
  close();
};
const unlink = () => {
  emit('update', undefined);
  close();
};
const destroy = () =>
  run(async () => {
    if (!confirm('Apagar o documento de vez? Ele some de todos os itens que o usam.')) return;
    await api('DELETE', `${base.value}/${props.docId}`);
    unlink();
  });
</script>

<template>
  <div class="row wrap item-doc">
    <button v-if="docId" type="button" class="ghost" @click="open(false)">Ler documento</button>
    <button v-if="master" type="button" class="link" @click="open(true)">{{ docId ? 'Editar documento' : 'Anexar documento' }}</button>
  </div>
  <Teleport to="body">
    <dialog ref="dialog" class="doc-dialog" @close="shown = false">
      <template v-if="shown">
        <template v-if="editing">
          <h2>{{ docId ? 'Editar documento' : 'Anexar documento' }}</h2>
          <label v-if="!docId && others.length">Usar um que já existe
            <select @change="reuse">
              <option value="">Escrever um novo</option>
              <option v-for="d in others" :key="d.id" :value="d.id">{{ d.title }}</option>
            </select>
          </label>
          <label>Título<input v-model="title" maxlength="120" /></label>
          <label>Texto<textarea v-model="body" rows="10" maxlength="20000" placeholder="A carta, a página do diário, a anotação…"></textarea></label>
          <label>Arquivo (PDF ou imagem, até 5 MB)<input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" @change="pick" /></label>
          <label v-if="doc?.file" class="check"><input v-model="dropFile" type="checkbox" />Tirar o arquivo atual</label>
          <p class="muted">Depois, salve a ficha ou o marcador para o item guardar o documento.</p>
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <div class="row wrap">
            <button type="button" :disabled="busy || !title.trim()" @click="save">Salvar documento</button>
            <button type="button" class="ghost" @click="close">Cancelar</button>
            <button v-if="docId" type="button" class="link" @click="unlink">Tirar do item</button>
            <button v-if="docId" type="button" class="link" :disabled="busy" @click="destroy">Apagar documento</button>
          </div>
        </template>
        <template v-else>
          <h2>{{ doc?.title ?? 'Documento' }}</h2>
          <p v-if="error" class="error" role="alert">{{ error }}</p>
          <p v-if="doc?.body" class="pre paper">{{ doc.body }}</p>
          <img v-if="doc?.file && doc.fileType !== 'application/pdf'" class="doc-image" :src="doc.file" :alt="doc.title" />
          <p v-if="doc?.file"><a :href="doc.file" target="_blank" rel="noopener">{{ doc.fileType === 'application/pdf' ? 'Abrir o PDF' : 'Abrir a imagem em tamanho cheio' }}</a></p>
          <button type="button" class="ghost" @click="close">Fechar</button>
        </template>
      </template>
    </dialog>
  </Teleport>
</template>
