'use client'

import Link from 'next/link'
import { type FC, useEffect, useRef, useState } from 'react'

import type { DraftTaskProposal, TaskParent } from '@devlog/shared'

import { Button } from '@/components/Button/Button'
import { Dialog } from '@/components/Dialog/Dialog'
import { DraftTaskPanel } from '@/components/DraftTaskPanel/DraftTaskPanel'
import { TaskForm } from '@/components/TaskForm/TaskForm'
import { useCreateTask } from '@/hooks/useCreateTask'
import type { TaskFormValues } from '@/types/taskForm'
import { formParentOf, toTaskFormValues } from '@/utils/draftTask'
import { EMPTY_TASK_FORM, getSubmitErrors, toCreateTaskInput } from '@/utils/taskForm'

import styles from './AddTaskButton.module.scss'

type AddTaskButtonProps = {
  parentId?: number
}

type DialogView = 'form' | 'assist'

const focusFirstField = (container: HTMLElement | null) =>
  container?.querySelector<HTMLElement>('input, textarea, select')?.focus()

const AddTaskButton: FC<AddTaskButtonProps> = ({ parentId }) => {
  const [isOpen, setIsOpen] = useState(false)
  const [view, setView] = useState<DialogView>('form')
  const [formValues, setFormValues] = useState<TaskFormValues>(EMPTY_TASK_FORM)
  const [formParent, setFormParent] = useState<TaskParent | null>(null)
  const [formKey, setFormKey] = useState(0)
  const formViewRef = useRef<HTMLDivElement>(null)
  const { mutateAsync: createTask } = useCreateTask()

  const isSubtask = parentId !== undefined
  const label = isSubtask ? 'Add subtask' : 'New task'
  const heading = isSubtask || formParent ? 'New subtask' : 'New task'

  const handleClose = () => {
    setIsOpen(false)
    setView('form')
    setFormValues(EMPTY_TASK_FORM)
    setFormParent(null)
  }

  const handleApply = (proposal: DraftTaskProposal) => {
    setFormValues(toTaskFormValues(proposal))
    setFormParent(formParentOf(proposal))
    setFormKey((key) => key + 1)
    setView('form')
  }

  const handleMakeTopLevel = () => {
    setFormParent(null)
    focusFirstField(formViewRef.current)
  }

  const handleSubmit = async (values: TaskFormValues) => {
    const input = toCreateTaskInput(values, parentId ?? formParent?.id)
    if (!input.success) return input.errors

    try {
      await createTask(input.data)
      handleClose()
      return null
    } catch (error) {
      return getSubmitErrors(error)
    }
  }

  useEffect(() => focusFirstField(formViewRef.current), [isOpen, view, formKey])

  return (
    <>
      <Button variant={isSubtask ? 'secondary' : 'primary'} onClick={() => setIsOpen(true)}>
        {label}
      </Button>
      <Dialog isOpen={isOpen} heading={heading} onClose={handleClose}>
        <div ref={formViewRef} className={styles.formView} hidden={view !== 'form'}>
          {!isSubtask && (
            <div className={styles.assist}>
              <Button onClick={() => setView('assist')}>Help me write it</Button>
            </div>
          )}
          {formParent && (
            <div className={styles.parent}>
              <p className={styles.parentText}>
                Subtask of{' '}
                <Link href={`/tasks/${formParent.id}`} className={styles.parentLink}>
                  #{formParent.id} {formParent.title}
                </Link>
              </p>
              <Button variant="ghost" onClick={handleMakeTopLevel}>
                Make it top-level
              </Button>
            </div>
          )}
          <TaskForm
            key={formKey}
            initialValues={formValues}
            submitLabel="Create"
            onSubmit={handleSubmit}
            onCancel={handleClose}
          />
        </div>
        {view === 'assist' && (
          <DraftTaskPanel
            onApply={handleApply}
            onBack={() => setView('form')}
            onClose={handleClose}
          />
        )}
      </Dialog>
    </>
  )
}

export { AddTaskButton }
