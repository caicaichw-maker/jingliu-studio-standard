import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { IconCheck, IconChevronDown } from '@tabler/icons-react'
import './workbenchSelect.css'

export type WorkbenchOption<T extends string> = {value:T; label:string; detail?:string; issue?:boolean}

export function WorkbenchSelect<T extends string>({label,value,options,onChange,disabled,icon,placement='below'}:{
  label:string; value:T; options:readonly WorkbenchOption<T>[]; onChange:(value:T)=>void;
  disabled?:boolean; icon?:ReactNode; placement?:'above'|'below';
}) {
  const id=useId(), root=useRef<HTMLDivElement>(null), trigger=useRef<HTMLButtonElement>(null), list=useRef<HTMLDivElement>(null)
  const [open,setOpen]=useState(false), [active,setActive]=useState(0)
  const shown=open&&!disabled
  const selectedIndex=options.findIndex(option=>option.value===value)
  const activeIndex=Math.min(active, options.length-1)
  const selected=options[selectedIndex]?.label

  function openList() {
    setActive(Math.max(0,selectedIndex))
    setOpen(true)
  }

  function closeList(restoreFocus=false) {
    setOpen(false)
    if (restoreFocus) trigger.current?.focus()
  }

  function choose(option:WorkbenchOption<T>) {
    onChange(option.value)
    closeList(true)
  }

  useLayoutEffect(()=>{ if (shown) list.current?.focus({preventScroll:true}) },[shown])
  useLayoutEffect(()=>{
    const menu=list.current, option=menu?.children[activeIndex] as HTMLElement | undefined
    if (!menu||!option) return
    if (option.offsetTop<menu.scrollTop) menu.scrollTop=option.offsetTop
    else if (option.offsetTop+option.offsetHeight>menu.scrollTop+menu.clientHeight) {
      menu.scrollTop=option.offsetTop+option.offsetHeight-menu.clientHeight
    }
  },[shown,activeIndex])
  useEffect(()=>{
    if (!shown) return
    const owner=root.current?.ownerDocument
    const dismiss=(event:PointerEvent)=>{ if (!root.current?.contains(event.target as Node)) setOpen(false) }
    owner?.addEventListener('pointerdown',dismiss,true)
    return ()=>owner?.removeEventListener('pointerdown',dismiss,true)
  },[shown])
  useEffect(()=>{ if (disabled) setOpen(false) },[disabled])

  function navigate(event:KeyboardEvent<HTMLDivElement>) {
    const {key}=event
    if (key==='Escape') closeList(true)
    else if (key==='ArrowUp') setActive(Math.max(0,activeIndex-1))
    else if (key==='ArrowDown') setActive(Math.min(options.length-1,activeIndex+1))
    else if (key==='Home') setActive(0)
    else if (key==='End') setActive(options.length-1)
    else if (key==='Enter'||key===' ') { const option=options[activeIndex]; if(option)choose(option) }
    else if (key==='Tab'&&event.shiftKey) { closeList(true); return }
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  return <div className="dw-select-menu" data-placement={placement} ref={root} onBlur={event=>{
    if(!event.currentTarget.contains(event.relatedTarget))closeList()
  }}>
    <button ref={trigger} type="button" className="dw-select-trigger" aria-label={label} title={selected}
      aria-haspopup="listbox" aria-expanded={shown} aria-controls={shown?id:undefined} disabled={disabled}
      onClick={()=>shown?closeList():openList()} onKeyDown={event=>{
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();openList()}
      }}>
      {icon}<span>{selected}</span><IconChevronDown className="dw-select-chevron" size={13} aria-hidden="true"/>
    </button>
    {shown&&<div id={id} ref={list} className="dw-select-list" role="listbox" aria-label={label} tabIndex={-1}
      aria-activedescendant={activeIndex>=0?`${id}-${activeIndex}`:undefined} onKeyDown={navigate}>
      {options.map((option,index)=><div key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value===value}
        className="dw-select-option" data-active={index===activeIndex} data-issue={option.issue||undefined}
        onMouseMove={()=>setActive(index)} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(option)}>
        <span title={option.label}>{option.label}</span>{option.detail&&<small>{option.detail}</small>}
        {option.value===value&&<IconCheck size={15} aria-hidden="true"/>}
      </div>)}
    </div>}
  </div>
}
