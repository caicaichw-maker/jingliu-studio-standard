import React from 'react'
import { ActionIcon, Button, FileButton, Group, Stack, Text, Textarea, TextInput, UnstyledButton } from '@mantine/core'
import { IconFileText, IconPhotoUp, IconPlus, IconX } from '@tabler/icons-react'
import { createLlmNodePreset, uploadServerAssetFile, type LlmNodePresetDto } from '../../api/server'
import './styleLibrary.css'

const STYLE_PROMPT_LIMIT = 4000
const STYLE_IMAGE_TYPES = 'image/png,image/jpeg,image/webp,image/gif'

export function CustomStyleForm({ initialPrompt, onSaved }: {
  initialPrompt: string
  onSaved: (preset: LlmNodePresetDto) => void
}) {
  const [opened, setOpened] = React.useState(false)
  const [name, setName] = React.useState('')
  const [prompt, setPrompt] = React.useState('')
  const [image, setImage] = React.useState<File | null>(null)
  const [preview, setPreview] = React.useState('')
  const [error, setError] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const submitting = React.useRef(false)
  const uploadedImage = React.useRef<{ file: File; url: string } | null>(null)
  const resetImageInput = React.useRef<() => void>(null)
  const resetPromptInput = React.useRef<() => void>(null)

  React.useEffect(() => {
    if (!image) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  const close = () => {
    setOpened(false)
    setName('')
    setPrompt('')
    setImage(null)
    setError('')
    uploadedImage.current = null
  }

  const importPrompt = async (file: File | null) => {
    if (!file || submitting.current) return
    resetPromptInput.current?.()
    setError('')
    setBusy(true)
    submitting.current = true
    try {
      if (file.size > STYLE_PROMPT_LIMIT * 4 + 3) throw new Error('风格提示词最多 4000 字符')
      const text = (await file.text()).trim()
      if (!text || text.includes('\uFFFD')) throw new Error('请上传非空的 UTF-8 文本文件')
      if (text.length > STYLE_PROMPT_LIMIT) throw new Error('风格提示词最多 4000 字符')
      setPrompt(text)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '读取提示词文件失败')
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }

  const chooseImage = (file: File | null) => {
    if (!file) return
    resetImageInput.current?.()
    if (!file.size || !STYLE_IMAGE_TYPES.split(',').includes(file.type)) {
      setError('请选择有效的 PNG、JPG、WebP 或 GIF 图片')
      return
    }
    setError('')
    uploadedImage.current = null
    setImage(file)
  }

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting.current || !name.trim() || !prompt.trim()) return
    submitting.current = true
    setBusy(true)
    setError('')
    try {
      let referenceImageUrl: string | null = null
      if (image) {
        if (uploadedImage.current?.file !== image) {
          const asset = await uploadServerAssetFile(image, image.name, { taskKind: 'style_reference' })
          const url: unknown = asset.data?.url
          if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) throw new Error('参考图上传后没有返回可用的图片地址')
          uploadedImage.current = { file: image, url }
        }
        referenceImageUrl = uploadedImage.current.url
      }
      const preset = await createLlmNodePreset({
        type: 'image',
        title: name.trim(),
        prompt: prompt.trim(),
        referenceImageUrl,
      })
      close()
      onSaved(preset)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '保存风格失败')
    } finally {
      setBusy(false)
      submitting.current = false
    }
  }

  return <div className="style-library-custom-form">
    {!opened ? <UnstyledButton className="style-library-custom-open" onClick={() => {
      setPrompt(initialPrompt)
      setOpened(true)
    }}><IconPlus size={16} />添加自定义风格</UnstyledButton> : (
      <form onSubmit={save}>
        <Stack gap={8}>
          <TextInput label="风格名称" placeholder="如：低饱和胶片" size="sm" autoFocus required maxLength={200}
            value={name} disabled={busy} onChange={event => setName(event.currentTarget.value)} />
          <Textarea label="风格提示词" placeholder="输入或粘贴风格提示词" size="sm" autosize minRows={2} maxRows={4}
            required maxLength={STYLE_PROMPT_LIMIT} value={prompt} disabled={busy} onChange={event => setPrompt(event.currentTarget.value)} />
          <Group gap={8}>
            <FileButton accept=".txt,.md" onChange={importPrompt} resetRef={resetPromptInput}>
              {props => <Button {...props} disabled={busy} variant="default" size="compact-sm" leftSection={<IconFileText size={15} />}>导入提示词文件</Button>}
            </FileButton>
            <FileButton accept={STYLE_IMAGE_TYPES} onChange={chooseImage} resetRef={resetImageInput}>
              {props => <Button {...props} disabled={busy} variant="default" size="compact-sm" leftSection={<IconPhotoUp size={15} />}>{image ? '更换参考图' : '上传参考图（可选）'}</Button>}
            </FileButton>
            {image && <Group className="style-library-uploaded-image" gap={6} wrap="nowrap">
              {preview && <img src={preview} alt="参考图预览" />}
              <Text size="xs" lineClamp={1} title={image.name}>{image.name}</Text>
              <ActionIcon variant="subtle" size="sm" disabled={busy} aria-label="移除参考图" onClick={() => {
                setImage(null)
                uploadedImage.current = null
              }}><IconX size={15} /></ActionIcon>
            </Group>}
          </Group>
          {error && <Text size="xs" c="red.4" role="alert">{error}</Text>}
          <Group justify="flex-end" gap={8}>
            <Button type="button" variant="subtle" size="compact-sm" disabled={busy} onClick={close}>取消</Button>
            <Button type="submit" size="compact-sm" disabled={busy || !name.trim() || !prompt.trim()}>保存到风格库</Button>
          </Group>
        </Stack>
      </form>
    )}
  </div>
}
