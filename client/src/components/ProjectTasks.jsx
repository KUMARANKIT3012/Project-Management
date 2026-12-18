import { format } from "date-fns";
import toast from "react-hot-toast";
import { useDispatch } from "react-redux";
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { deleteTask, updateTask } from "../features/workspaceSlice";
import {
    Bug,
    CalendarIcon,
    GitCommit,
    GripVertical,
    LayoutGrid,
    List,
    MessageSquare,
    Square,
    Trash,
    XIcon,
    Zap,
} from "lucide-react";
import { useAuth } from "@clerk/clerk-react";
import api from "../configs/api";

const typeIcons = {
    BUG: { icon: Bug, color: "text-red-600 dark:text-red-400" },
    FEATURE: { icon: Zap, color: "text-blue-600 dark:text-blue-400" },
    TASK: { icon: Square, color: "text-green-600 dark:text-green-400" },
    IMPROVEMENT: { icon: GitCommit, color: "text-purple-600 dark:text-purple-400" },
    OTHER: { icon: MessageSquare, color: "text-amber-600 dark:text-amber-400" },
};

const priorityTexts = {
    LOW: { background: "bg-red-100 dark:bg-red-950", prioritycolor: "text-red-600 dark:text-red-400" },
    MEDIUM: { background: "bg-blue-100 dark:bg-blue-950", prioritycolor: "text-blue-600 dark:text-blue-400" },
    HIGH: { background: "bg-emerald-100 dark:bg-emerald-950", prioritycolor: "text-emerald-600 dark:text-emerald-400" },
};

const COLUMNS = [
    {
        key: "TODO",
        label: "TODO",
        dotColor: "bg-zinc-400 dark:bg-zinc-500",
        badgeBg: "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
        borderTop: "border-t-zinc-400 dark:border-t-zinc-600",
    },
    {
        key: "IN_PROGRESS",
        label: "In Progress",
        dotColor: "bg-amber-500",
        badgeBg: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
        borderTop: "border-t-amber-500",
    },
    {
        key: "DONE",
        label: "Completed",
        dotColor: "bg-emerald-500",
        badgeBg: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
        borderTop: "border-t-emerald-500",
    },
];

const ProjectTasks = ({ tasks = [] }) => {
    const { getToken } = useAuth();
    const dispatch = useDispatch();
    const navigate = useNavigate();

    const [viewMode, setViewMode] = useState("board"); // 'board' or 'table'
    const [selectedTasks, setSelectedTasks] = useState([]);
    const [draggedTaskId, setDraggedTaskId] = useState(null);
    const [dragOverColumn, setDragOverColumn] = useState(null);
    const [isDragging, setIsDragging] = useState(false);

    const [filters, setFilters] = useState({
        status: "",
        type: "",
        priority: "",
        assignee: "",
    });

    const assigneeList = useMemo(
        () => Array.from(new Set(tasks.map((t) => t.assignee?.name).filter(Boolean))),
        [tasks]
    );

    const filteredTasks = useMemo(() => {
        return tasks.filter((task) => {
            const { status, type, priority, assignee } = filters;
            return (
                (!status || task.status === status) &&
                (!type || task.type === type) &&
                (!priority || task.priority === priority) &&
                (!assignee || task.assignee?.name === assignee)
            );
        });
    }, [filters, tasks]);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters((prev) => ({ ...prev, [name]: value }));
    };

    const handleStatusChange = async (taskId, newStatus) => {
        try {
            toast.loading("Updating status...");
            const token = await getToken();

            await api.put(
                `/api/tasks/${taskId}`,
                { status: newStatus },
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            let updatedTask = structuredClone(tasks.find((t) => t.id === taskId));
            if (updatedTask) {
                updatedTask.status = newStatus;
                dispatch(updateTask(updatedTask));
            }

            toast.dismissAll();
            toast.success("Task status updated successfully");
        } catch (error) {
            toast.dismissAll();
            toast.error(error?.response?.data?.message || error.message);
        }
    };

    const handleDelete = async () => {
        try {
            const confirm = window.confirm("Are you sure you want to delete the selected tasks?");
            if (!confirm) return;
            const token = await getToken();

            toast.loading("Deleting tasks...");

            await api.post(
                "/api/tasks/delete",
                { tasksIds: selectedTasks },
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            dispatch(deleteTask(selectedTasks));
            setSelectedTasks([]);

            toast.dismissAll();
            toast.success("Tasks deleted successfully");
        } catch (error) {
            toast.dismissAll();
            toast.error(error?.response?.data?.message || error.message);
        }
    };

    // Drag and Drop handlers
    const handleDragStart = (e, taskId) => {
        e.dataTransfer.setData("text/plain", taskId);
        e.dataTransfer.effectAllowed = "move";
        setDraggedTaskId(taskId);
        setIsDragging(true);
    };

    const handleDragEnd = () => {
        setDraggedTaskId(null);
        setDragOverColumn(null);
        setTimeout(() => setIsDragging(false), 50);
    };

    const handleDragOver = (e, columnKey) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (dragOverColumn !== columnKey) {
            setDragOverColumn(columnKey);
        }
    };

    const handleDragLeave = (e, columnKey) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
            if (dragOverColumn === columnKey) {
                setDragOverColumn(null);
            }
        }
    };

    const handleDrop = async (e, columnKey) => {
        e.preventDefault();
        setDragOverColumn(null);
        const taskId = e.dataTransfer.getData("text/plain") || draggedTaskId;
        if (!taskId) return;

        const task = tasks.find((t) => t.id === taskId);
        if (!task || task.status === columnKey) return;

        await handleStatusChange(taskId, columnKey);
    };

    // Jira Card component
    const renderCard = (task) => {
        const { icon: Icon, color } = typeIcons[task.type] || {};
        const { background, prioritycolor } = priorityTexts[task.priority] || {};
        const isSelected = selectedTasks.includes(task.id);
        const isBeingDragged = draggedTaskId === task.id;

        return (
            <div
                key={task.id}
                draggable
                onDragStart={(e) => handleDragStart(e, task.id)}
                onDragEnd={handleDragEnd}
                onClick={() => {
                    if (!isDragging) {
                        navigate(`/taskDetails?projectId=${task.projectId}&taskId=${task.id}`);
                    }
                }}
                className={`group relative bg-white dark:bg-zinc-800/90 border rounded-lg p-3.5 shadow-sm hover:shadow-md transition-all cursor-grab active:cursor-grabbing flex flex-col gap-2.5 select-none ${
                    isSelected
                        ? "border-blue-500 ring-1 ring-blue-500"
                        : "border-zinc-200 dark:border-zinc-700/80 hover:border-zinc-400 dark:hover:border-zinc-600"
                } ${isBeingDragged ? "opacity-30 scale-[0.98] ring-2 ring-blue-500" : ""}`}
            >
                {/* Header: Checkbox + Type + Priority */}
                <div className="flex items-center justify-between gap-2" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-2">
                        <input
                            type="checkbox"
                            className="size-3.5 accent-blue-600 rounded cursor-pointer"
                            onChange={() =>
                                selectedTasks.includes(task.id)
                                    ? setSelectedTasks(selectedTasks.filter((i) => i !== task.id))
                                    : setSelectedTasks((prev) => [...prev, task.id])
                            }
                            checked={isSelected}
                        />
                        <div className="flex items-center gap-1.5">
                            {Icon && <Icon className={`size-3.5 ${color}`} />}
                            <span className={`text-[11px] font-semibold uppercase tracking-wider ${color}`}>
                                {task.type}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded uppercase ${background} ${prioritycolor}`}>
                            {task.priority}
                        </span>
                    </div>
                </div>

                {/* Title */}
                <div>
                    <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                        {task.title}
                    </h4>
                    {task.description && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 mt-1">
                            {task.description}
                        </p>
                    )}
                </div>

                {/* Footer: Assignee & Due Date & Drag handle */}
                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-700/60 text-xs text-zinc-500 dark:text-zinc-400">
                    <div className="flex items-center gap-1.5 min-w-0 max-w-[130px]" title={task.assignee?.name || "Unassigned"}>
                        {task.assignee?.image ? (
                            <img
                                src={task.assignee.image}
                                className="size-5 rounded-full object-cover shrink-0"
                                alt={task.assignee?.name || "avatar"}
                            />
                        ) : (
                            <div className="size-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px] font-medium shrink-0">
                                {task.assignee?.name ? task.assignee.name.charAt(0).toUpperCase() : "?"}
                            </div>
                        )}
                        <span className="truncate text-zinc-700 dark:text-zinc-300 font-medium text-xs">
                            {task.assignee?.name || "Unassigned"}
                        </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {task.due_date && (
                            <div className="flex items-center gap-1 text-zinc-500 dark:text-zinc-400 text-xs">
                                <CalendarIcon className="size-3.5" />
                                <span>{format(new Date(task.due_date), "dd MMM")}</span>
                            </div>
                        )}
                        <GripVertical className="size-4 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-colors" />
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div>
            {/* Top Toolbar: Filters & View Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                {/* Filters */}
                <div className="flex flex-wrap items-center gap-3">
                    {["status", "type", "priority", "assignee"].map((name) => {
                        const options = {
                            status: [
                                { label: "All Statuses", value: "" },
                                { label: "To Do", value: "TODO" },
                                { label: "In Progress", value: "IN_PROGRESS" },
                                { label: "Completed", value: "DONE" },
                            ],
                            type: [
                                { label: "All Types", value: "" },
                                { label: "Task", value: "TASK" },
                                { label: "Bug", value: "BUG" },
                                { label: "Feature", value: "FEATURE" },
                                { label: "Improvement", value: "IMPROVEMENT" },
                                { label: "Other", value: "OTHER" },
                            ],
                            priority: [
                                { label: "All Priorities", value: "" },
                                { label: "Low", value: "LOW" },
                                { label: "Medium", value: "MEDIUM" },
                                { label: "High", value: "HIGH" },
                            ],
                            assignee: [
                                { label: "All Assignees", value: "" },
                                ...assigneeList.map((n) => ({ label: n, value: n })),
                            ],
                        };
                        return (
                            <select
                                key={name}
                                name={name}
                                value={filters[name]}
                                onChange={handleFilterChange}
                                className="border not-dark:bg-white border-zinc-300 dark:border-zinc-800 outline-none px-3 py-1.5 rounded text-sm text-zinc-900 dark:text-zinc-200 cursor-pointer"
                            >
                                {options[name].map((opt, idx) => (
                                    <option key={idx} value={opt.value}>
                                        {opt.label}
                                    </option>
                                ))}
                            </select>
                        );
                    })}

                    {/* Reset filters */}
                    {(filters.status || filters.type || filters.priority || filters.assignee) && (
                        <button
                            type="button"
                            onClick={() => setFilters({ status: "", type: "", priority: "", assignee: "" })}
                            className="px-3 py-1.5 flex items-center gap-1.5 rounded bg-gradient-to-br from-purple-500 to-purple-600 text-white text-xs font-medium transition-opacity hover:opacity-90 cursor-pointer"
                        >
                            <XIcon className="size-3" /> Reset
                        </button>
                    )}

                    {selectedTasks.length > 0 && (
                        <button
                            type="button"
                            onClick={handleDelete}
                            className="px-3 py-1.5 flex items-center gap-1.5 rounded bg-gradient-to-br from-red-500 to-red-600 text-white text-xs font-medium transition-opacity hover:opacity-90 cursor-pointer"
                        >
                            <Trash className="size-3" /> Delete ({selectedTasks.length})
                        </button>
                    )}
                </div>

                {/* View Switcher: Board vs Table */}
                <div className="flex items-center bg-zinc-200/70 dark:bg-zinc-800 p-1 rounded-lg border border-zinc-300 dark:border-zinc-700">
                    <button
                        type="button"
                        onClick={() => setViewMode("board")}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                            viewMode === "board"
                                ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm"
                                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        }`}
                    >
                        <LayoutGrid className="size-3.5" />
                        Board
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode("table")}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-all cursor-pointer ${
                            viewMode === "table"
                                ? "bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white shadow-sm"
                                : "text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                        }`}
                    >
                        <List className="size-3.5" />
                        Table
                    </button>
                </div>
            </div>

            {/* 3-Column Jira Kanban Board View */}
            {viewMode === "board" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {COLUMNS.map((col) => {
                        const colTasks = filteredTasks.filter((t) => t.status === col.key);
                        const isOver = dragOverColumn === col.key;

                        return (
                            <div
                                key={col.key}
                                onDragOver={(e) => handleDragOver(e, col.key)}
                                onDragLeave={(e) => handleDragLeave(e, col.key)}
                                onDrop={(e) => handleDrop(e, col.key)}
                                className={`flex flex-col bg-zinc-100/70 dark:bg-zinc-900/50 rounded-xl border-t-4 ${col.borderTop} border border-zinc-200 dark:border-zinc-800 p-3.5 transition-all min-h-[480px] ${
                                    isOver
                                        ? "ring-2 ring-blue-500 bg-blue-50/40 dark:bg-blue-950/20 border-dashed"
                                        : ""
                                }`}
                            >
                                {/* Column Header */}
                                <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-200 dark:border-zinc-800">
                                    <div className="flex items-center gap-2">
                                        <span className={`size-2.5 rounded-full ${col.dotColor}`} />
                                        <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-200 tracking-wide uppercase">
                                            {col.label}
                                        </h3>
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${col.badgeBg}`}>
                                            {colTasks.length}
                                        </span>
                                    </div>
                                </div>

                                {/* Task Cards list / Drop area */}
                                <div className="flex-1 flex flex-col gap-3 overflow-y-auto no-scrollbar">
                                    {colTasks.length > 0 ? (
                                        colTasks.map((task) => renderCard(task))
                                    ) : (
                                        <div
                                            className={`flex-1 flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-lg transition-colors text-center ${
                                                isOver
                                                    ? "border-blue-400 bg-blue-50/20 text-blue-500 dark:text-blue-400"
                                                    : "border-zinc-300 dark:border-zinc-800 text-zinc-400 dark:text-zinc-600"
                                            }`}
                                        >
                                            <p className="text-xs font-medium">
                                                {isOver ? "Release to drop here" : "No tasks in this stage"}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Table / List View */}
            {viewMode === "table" && (
                <div className="overflow-auto rounded-lg lg:border border-zinc-300 dark:border-zinc-800">
                    <div className="w-full">
                        {/* Desktop Table */}
                        <div className="hidden lg:block overflow-x-auto">
                            <table className="min-w-full text-sm text-left not-dark:bg-white text-zinc-900 dark:text-zinc-300">
                                <thead className="text-xs uppercase dark:bg-zinc-800/70 text-zinc-500 dark:text-zinc-400 ">
                                    <tr>
                                        <th className="pl-3 pr-1 py-3">
                                            <input
                                                onChange={() =>
                                                    selectedTasks.length === tasks.length
                                                        ? setSelectedTasks([])
                                                        : setSelectedTasks(tasks.map((t) => t.id))
                                                }
                                                checked={tasks.length > 0 && selectedTasks.length === tasks.length}
                                                type="checkbox"
                                                className="size-3.5 accent-blue-600 cursor-pointer"
                                            />
                                        </th>
                                        <th className="px-4 pl-0 py-3">Title</th>
                                        <th className="px-4 py-3">Type</th>
                                        <th className="px-4 py-3">Priority</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Assignee</th>
                                        <th className="px-4 py-3">Due Date</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredTasks.length > 0 ? (
                                        filteredTasks.map((task) => {
                                            const { icon: Icon, color } = typeIcons[task.type] || {};
                                            const { background, prioritycolor } = priorityTexts[task.priority] || {};

                                            return (
                                                <tr
                                                    key={task.id}
                                                    onClick={() =>
                                                        navigate(`/taskDetails?projectId=${task.projectId}&taskId=${task.id}`)
                                                    }
                                                    className="border-t border-zinc-300 dark:border-zinc-800 group hover:bg-zinc-50 dark:hover:bg-zinc-700/50 transition-all cursor-pointer"
                                                >
                                                    <td onClick={(e) => e.stopPropagation()} className="pl-3 pr-1">
                                                        <input
                                                            type="checkbox"
                                                            className="size-3.5 accent-blue-600 cursor-pointer"
                                                            onChange={() =>
                                                                selectedTasks.includes(task.id)
                                                                    ? setSelectedTasks(selectedTasks.filter((i) => i !== task.id))
                                                                    : setSelectedTasks((prev) => [...prev, task.id])
                                                            }
                                                            checked={selectedTasks.includes(task.id)}
                                                        />
                                                    </td>
                                                    <td className="px-4 pl-0 py-2.5 font-medium">{task.title}</td>
                                                    <td className="px-4 py-2.5">
                                                        <div className="flex items-center gap-2">
                                                            {Icon && <Icon className={`size-4 ${color}`} />}
                                                            <span className={`uppercase text-xs ${color}`}>{task.type}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-2.5">
                                                        <span className={`text-xs px-2 py-1 rounded ${background} ${prioritycolor}`}>
                                                            {task.priority}
                                                        </span>
                                                    </td>
                                                    <td onClick={(e) => e.stopPropagation()} className="px-4 py-2.5">
                                                        <select
                                                            name="status"
                                                            onChange={(e) => handleStatusChange(task.id, e.target.value)}
                                                            value={task.status}
                                                            className="group-hover:ring ring-zinc-200 dark:ring-zinc-700 outline-none px-2 pr-4 py-1 rounded text-sm text-zinc-900 dark:text-zinc-200 cursor-pointer bg-transparent border border-zinc-300 dark:border-zinc-700"
                                                        >
                                                            <option value="TODO">To Do</option>
                                                            <option value="IN_PROGRESS">In Progress</option>
                                                            <option value="DONE">Completed</option>
                                                        </select>
                                                    </td>
                                                    <td className="px-4 py-2.5">
                                                        <div className="flex items-center gap-2">
                                                            {task.assignee?.image ? (
                                                                <img
                                                                    src={task.assignee.image}
                                                                    className="size-5 rounded-full object-cover"
                                                                    alt="avatar"
                                                                />
                                                            ) : (
                                                                <div className="size-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                                                                    {task.assignee?.name?.charAt(0) || "?"}
                                                                </div>
                                                            )}
                                                            <span>{task.assignee?.name || "-"}</span>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-2.5">
                                                        <div className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400">
                                                            <CalendarIcon className="size-4" />
                                                            {task.due_date ? format(new Date(task.due_date), "dd MMMM") : "-"}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan="7" className="text-center text-zinc-500 dark:text-zinc-400 py-6">
                                                No tasks found for the selected filters.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Mobile List View */}
                        <div className="lg:hidden flex flex-col gap-4">
                            {filteredTasks.length > 0 ? (
                                filteredTasks.map((task) => {
                                    const { icon: Icon, color } = typeIcons[task.type] || {};
                                    const { background, prioritycolor } = priorityTexts[task.priority] || {};

                                    return (
                                        <div
                                            key={task.id}
                                            className="dark:bg-gradient-to-br dark:from-zinc-800/70 dark:to-zinc-900/50 border border-zinc-300 dark:border-zinc-800 rounded-lg p-4 flex flex-col gap-2"
                                        >
                                            <div className="flex items-center justify-between">
                                                <h3 className="text-zinc-900 dark:text-zinc-200 text-sm font-semibold">
                                                    {task.title}
                                                </h3>
                                                <input
                                                    type="checkbox"
                                                    className="size-4 accent-blue-600"
                                                    onChange={() =>
                                                        selectedTasks.includes(task.id)
                                                            ? setSelectedTasks(selectedTasks.filter((i) => i !== task.id))
                                                            : setSelectedTasks((prev) => [...prev, task.id])
                                                    }
                                                    checked={selectedTasks.includes(task.id)}
                                                />
                                            </div>

                                            <div className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-2">
                                                {Icon && <Icon className={`size-4 ${color}`} />}
                                                <span className={`${color} uppercase`}>{task.type}</span>
                                            </div>

                                            <div>
                                                <span className={`text-xs px-2 py-1 rounded ${background} ${prioritycolor}`}>
                                                    {task.priority}
                                                </span>
                                            </div>

                                            <div>
                                                <label className="text-zinc-600 dark:text-zinc-400 text-xs">Status</label>
                                                <select
                                                    name="status"
                                                    onChange={(e) => handleStatusChange(task.id, e.target.value)}
                                                    value={task.status}
                                                    className="w-full mt-1 bg-zinc-100 dark:bg-zinc-800 ring-1 ring-zinc-300 dark:ring-zinc-700 outline-none px-2 py-1 rounded text-sm text-zinc-900 dark:text-zinc-200"
                                                >
                                                    <option value="TODO">To Do</option>
                                                    <option value="IN_PROGRESS">In Progress</option>
                                                    <option value="DONE">Completed</option>
                                                </select>
                                            </div>

                                            <div className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                                                <img src={task.assignee?.image} className="size-5 rounded-full" alt="avatar" />
                                                {task.assignee?.name || "-"}
                                            </div>

                                            <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
                                                <CalendarIcon className="size-4" />
                                                {task.due_date ? format(new Date(task.due_date), "dd MMMM") : "-"}
                                            </div>
                                        </div>
                                    );
                                })
                            ) : (
                                <p className="text-center text-zinc-500 dark:text-zinc-400 py-4">
                                    No tasks found for the selected filters.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProjectTasks;
