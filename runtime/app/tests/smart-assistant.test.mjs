import test from 'node:test';
import assert from 'node:assert/strict';
import {routeSmart,studioTaskFor} from '../../assistant.mjs';

test('smart assistant keeps ordinary conversation in reply mode', async () => {
  let prompt = '';
  const result = await routeSmart('API', {prompt:'这个配色为什么显得沉闷？', projectId:'project-1'}, async (_provider, text) => {
    prompt = text;
    return {type:'reply', message:'主要是深色面积偏大，可以先增加浅色留白。'};
  });
  assert.equal(result.type, 'reply');
  assert.match(result.message, /浅色留白/);
  assert.match(prompt, /Current project open: yes/);
});

test('smart assistant carries prior turns into short follow-ups', async () => {
  let prompt = '';
  const result = await routeSmart('API', {
    prompt:'好，就这样改',
    projectId:'project-1',
    previous:[{request:'主标题太小，建议放大吗？', answer:'建议放大约 20%，同时保持上下留白。'}]
  }, async (_provider, text) => {
    prompt = text;
    return {type:'edit'};
  });
  assert.equal(result.type, 'edit');
  assert.match(prompt, /主标题太小/);
  assert.match(prompt, /就这样改/);
});

test('smart assistant asks to open a project before editing', async () => {
  const result = await routeSmart('API', {prompt:'把主标题放大'}, async () => ({type:'edit'}));
  assert.equal(result.type, 'reply');
  assert.match(result.message, /先打开要修改的工程/);
});

test('smart assistant accepts a clear request to create a project', async () => {
  const result = await routeSmart('API', {prompt:'新建一款茶叶包装'}, async () => ({type:'create'}));
  assert.equal(result.type, 'create');
});

test('smart assistant rejects malformed intent output', async () => {
  await assert.rejects(
    routeSmart('API', {prompt:'你好'}, async () => ({type:'tool_call'})),
    /暂时没能判断/
  );
});

test('studio reuses its own workbench task across edits', () => {
  assert.equal(studioTaskFor('session-1'), 'studio-session-1');
  assert.equal(studioTaskFor('session-1', 'studio-legacy-task'), 'studio-legacy-task');
  assert.throws(() => studioTaskFor('session-1', 'external-agent-task'), /绑定其他任务/);
});

test('project questions use read-only inspection and require a target', async () => {
  const ask=async()=>({type:'inspect'});
  const prompt='现在的盒子有多宽？';
  assert.equal((await routeSmart('API',{prompt,projectId:'p'},ask)).type,'inspect');
  assert.equal((await routeSmart('API',{prompt},ask)).type,'reply');
});
